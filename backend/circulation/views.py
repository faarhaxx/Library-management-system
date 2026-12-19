from datetime import timedelta
from decimal import Decimal

from django.db.models import Count, F, Q, Sum
from django.db.models.functions import Coalesce, TruncDate, TruncMonth
from django.utils import timezone
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import Student, User
from accounts.permissions import IsAdminOrLibrarian
from catalog.models import Book, Category
from .models import BookIssue, BookReturn, Fine, Reservation, Transaction
from .serializers import (
    BookIssueSerializer,
    BookReturnSerializer,
    FinePaymentInputSerializer,
    FineSerializer,
    IssueBookInputSerializer,
    ReservationCreateSerializer,
    ReservationSerializer,
    ReturnBookInputSerializer,
    TransactionSerializer,
)
from .services import (
    create_reservation,
    issue_book,
    record_fine_payment,
    return_book,
    sync_overdue_and_expired,
    waive_fine,
)


class BookIssueViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = BookIssueSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        sync_overdue_and_expired()
        qs = (
            BookIssue.objects.select_related(
                'book',
                'book__author',
                'book__category',
                'student',
                'student__user',
                'issued_by',
                'book_return',
                'book_return__received_by',
            )
            .order_by('-issue_date', '-created_at')
        )
        user = self.request.user
        if user.role == User.Role.STUDENT:
            qs = qs.filter(student__user=user)

        status_param = self.request.query_params.get('status', '').upper()
        if status_param in dict(BookIssue.Status.choices):
            qs = qs.filter(status=status_param)
        elif status_param == 'ACTIVE':
            qs = qs.filter(status__in=[BookIssue.Status.ISSUED, BookIssue.Status.OVERDUE])

        search = self.request.query_params.get('search', '').strip()
        if search:
            qs = qs.filter(
                Q(book__title__icontains=search)
                | Q(book__isbn__icontains=search)
                | Q(student__student_id__icontains=search)
                | Q(student__user__first_name__icontains=search)
                | Q(student__user__last_name__icontains=search)
            )

        student_id = self.request.query_params.get('student')
        if student_id and user.role in (User.Role.ADMIN, User.Role.LIBRARIAN):
            qs = qs.filter(student_id=student_id)
        return qs

    def create(self, request):
        if request.user.role not in (User.Role.ADMIN, User.Role.LIBRARIAN):
            return Response(
                {'detail': 'Only administrators or librarians can issue books.'},
                status=status.HTTP_403_FORBIDDEN,
            )
        serializer = IssueBookInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        issue = issue_book(
            book_id=serializer.validated_data['book'],
            student_id=serializer.validated_data['student'],
            issued_by=request.user,
            issue_date=serializer.validated_data.get('issue_date'),
            due_date=serializer.validated_data.get('due_date'),
            notes=serializer.validated_data.get('notes', ''),
        )
        return Response(
            BookIssueSerializer(issue, context={'request': request}).data,
            status=status.HTTP_201_CREATED,
        )

    @action(detail=True, methods=['post'])
    def return_book(self, request, pk=None):
        if request.user.role not in (User.Role.ADMIN, User.Role.LIBRARIAN):
            return Response(
                {'detail': 'Only administrators or librarians can accept book returns.'},
                status=status.HTTP_403_FORBIDDEN,
            )
        serializer = ReturnBookInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        book_return = return_book(
            issue_id=int(pk),
            received_by=request.user,
            return_date=serializer.validated_data.get('return_date'),
            condition=serializer.validated_data['condition'],
            damage_fee=serializer.validated_data.get('damage_fee', Decimal('0.00')),
            notes=serializer.validated_data.get('notes', ''),
        )
        issue = BookIssue.objects.select_related(
            'book', 'book__author', 'book__category', 'student', 'student__user', 'issued_by', 'book_return'
        ).get(pk=book_return.book_issue_id)
        return Response(BookIssueSerializer(issue, context={'request': request}).data)


class BookReturnViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = BookReturnSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        qs = BookReturn.objects.select_related('book_issue', 'book_issue__book', 'book_issue__student', 'received_by')
        if self.request.user.role == User.Role.STUDENT:
            qs = qs.filter(book_issue__student__user=self.request.user)
        return qs


class ReservationViewSet(viewsets.ModelViewSet):
    serializer_class = ReservationSerializer
    permission_classes = [IsAuthenticated]
    http_method_names = ['get', 'post', 'delete', 'head', 'options']

    def get_queryset(self):
        sync_overdue_and_expired()
        qs = Reservation.objects.select_related(
            'book', 'book__author', 'student', 'student__user', 'handled_by'
        ).order_by('-reservation_date')

        if self.request.user.role == User.Role.STUDENT:
            qs = qs.filter(student__user=self.request.user)

        status_param = self.request.query_params.get('status', '').upper()
        if status_param in dict(Reservation.Status.choices):
            qs = qs.filter(status=status_param)

        search = self.request.query_params.get('search', '').strip()
        if search:
            qs = qs.filter(
                Q(book__title__icontains=search)
                | Q(book__isbn__icontains=search)
                | Q(student__student_id__icontains=search)
                | Q(student__user__first_name__icontains=search)
                | Q(student__user__last_name__icontains=search)
            )
        return qs

    def create(self, request, *args, **kwargs):
        serializer = ReservationCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        if request.user.role == User.Role.STUDENT:
            student = getattr(request.user, 'student_profile', None)
            if not student:
                return Response({'detail': 'Student profile not found.'}, status=status.HTTP_400_BAD_REQUEST)
        else:
            student_id = serializer.validated_data.get('student')
            if not student_id:
                return Response({'student': 'Student is required when staff creates a reservation.'}, status=status.HTTP_400_BAD_REQUEST)
            student = Student.objects.filter(pk=student_id).first()
            if not student:
                return Response({'student': 'Student not found.'}, status=status.HTTP_404_NOT_FOUND)

        reservation = create_reservation(
            book_id=serializer.validated_data['book'],
            student=student,
            performed_by=request.user,
            notes=serializer.validated_data.get('notes', ''),
        )
        return Response(ReservationSerializer(reservation).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['post'])
    def approve(self, request, pk=None):
        if request.user.role not in (User.Role.ADMIN, User.Role.LIBRARIAN):
            return Response({'detail': 'Only staff can approve reservations.'}, status=status.HTTP_403_FORBIDDEN)
        reservation = self.get_object()
        if reservation.status != Reservation.Status.PENDING:
            return Response({'detail': 'Only pending reservations can be approved.'}, status=status.HTTP_400_BAD_REQUEST)
        reservation.status = Reservation.Status.APPROVED
        reservation.handled_by = request.user
        reservation.save(update_fields=['status', 'handled_by', 'updated_at'])
        return Response(ReservationSerializer(reservation).data)

    @action(detail=True, methods=['post'])
    def fulfill(self, request, pk=None):
        if request.user.role not in (User.Role.ADMIN, User.Role.LIBRARIAN):
            return Response({'detail': 'Only staff can fulfill reservations.'}, status=status.HTTP_403_FORBIDDEN)
        reservation = self.get_object()
        if reservation.status not in (Reservation.Status.PENDING, Reservation.Status.APPROVED):
            return Response({'detail': 'Reservation is not active.'}, status=status.HTTP_400_BAD_REQUEST)
        issue = issue_book(
            book_id=reservation.book_id,
            student_id=reservation.student_id,
            issued_by=request.user,
            notes=f'Fulfilled reservation #{reservation.id}',
        )
        reservation.refresh_from_db()
        return Response(
            {
                'reservation': ReservationSerializer(reservation).data,
                'issue': BookIssueSerializer(issue).data,
            }
        )

    @action(detail=True, methods=['post'])
    def cancel(self, request, pk=None):
        reservation = self.get_object()
        if request.user.role == User.Role.STUDENT and reservation.student.user_id != request.user.id:
            return Response({'detail': 'You can only cancel your own reservations.'}, status=status.HTTP_403_FORBIDDEN)
        if reservation.status not in (Reservation.Status.PENDING, Reservation.Status.APPROVED):
            return Response({'detail': 'Only pending or approved reservations can be cancelled.'}, status=status.HTTP_400_BAD_REQUEST)
        reservation.status = Reservation.Status.CANCELLED
        reservation.handled_by = request.user
        reservation.save(update_fields=['status', 'handled_by', 'updated_at'])
        return Response(ReservationSerializer(reservation).data)


class FineViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = FineSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        qs = Fine.objects.select_related(
            'student', 'student__user', 'book_issue', 'book_issue__book', 'collected_by'
        ).order_by('-issued_date', '-created_at')
        if self.request.user.role == User.Role.STUDENT:
            qs = qs.filter(student__user=self.request.user)

        status_param = self.request.query_params.get('status', '').upper()
        if status_param in dict(Fine.Status.choices):
            qs = qs.filter(status=status_param)

        search = self.request.query_params.get('search', '').strip()
        if search:
            qs = qs.filter(
                Q(student__student_id__icontains=search)
                | Q(student__user__first_name__icontains=search)
                | Q(student__user__last_name__icontains=search)
                | Q(book_issue__book__title__icontains=search)
                | Q(reason__icontains=search)
            )
        return qs

    @action(detail=True, methods=['post'])
    def pay(self, request, pk=None):
        if request.user.role not in (User.Role.ADMIN, User.Role.LIBRARIAN):
            return Response(
                {'detail': 'Only administrators or librarians can record fine payments.'},
                status=status.HTTP_403_FORBIDDEN,
            )
        serializer = FinePaymentInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        fine = record_fine_payment(
            fine_id=int(pk),
            amount=serializer.validated_data['amount'],
            collected_by=request.user,
            notes=serializer.validated_data.get('notes', ''),
        )
        return Response(FineSerializer(fine).data)

    @action(detail=True, methods=['post'])
    def waive(self, request, pk=None):
        if request.user.role != User.Role.ADMIN:
            return Response(
                {'detail': 'Only administrators can waive fines.'},
                status=status.HTTP_403_FORBIDDEN,
            )
        fine = waive_fine(
            fine_id=int(pk),
            waived_by=request.user,
            notes=request.data.get('notes', ''),
        )
        return Response(FineSerializer(fine).data)


class TransactionViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    serializer_class = TransactionSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        qs = Transaction.objects.select_related(
            'student', 'student__user', 'book', 'performed_by'
        ).order_by('-timestamp')
        if self.request.user.role == User.Role.STUDENT:
            qs = qs.filter(student__user=self.request.user)

        tx_type = self.request.query_params.get('transaction_type', '').upper()
        if tx_type in dict(Transaction.TransactionType.choices):
            qs = qs.filter(transaction_type=tx_type)

        search = self.request.query_params.get('search', '').strip()
        if search:
            qs = qs.filter(
                Q(reference_code__icontains=search)
                | Q(description__icontains=search)
                | Q(book__title__icontains=search)
                | Q(student__student_id__icontains=search)
                | Q(student__user__first_name__icontains=search)
                | Q(student__user__last_name__icontains=search)
            )
        return qs


class DashboardView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        sync_overdue_and_expired()
        user = request.user

        if user.role == User.Role.STUDENT:
            student = getattr(user, 'student_profile', None)
            if not student:
                return Response({'detail': 'Student profile not found.'}, status=status.HTTP_404_NOT_FOUND)

            my_issues = BookIssue.objects.filter(student=student).select_related('book', 'book__author', 'book__category')
            active_issues = my_issues.filter(status__in=[BookIssue.Status.ISSUED, BookIssue.Status.OVERDUE])
            overdue_count = active_issues.filter(status=BookIssue.Status.OVERDUE).count()
            unpaid_fines = (
                Fine.objects.filter(student=student, status__in=[Fine.Status.UNPAID, Fine.Status.PARTIAL])
                .aggregate(total=Coalesce(Sum(F('amount') - F('paid_amount')), Decimal('0.00')))['total']
            )
            active_reservations = Reservation.objects.filter(
                student=student,
                status__in=[Reservation.Status.PENDING, Reservation.Status.APPROVED],
            ).count()
            recent_txs = Transaction.objects.filter(student=student).select_related('book', 'student', 'student__user', 'performed_by')[:8]

            return Response(
                {
                    'role': user.role,
                    'stats': {
                        'active_issued_books': active_issues.count(),
                        'overdue_books': overdue_count,
                        'total_borrowed': my_issues.count(),
                        'unpaid_fines': unpaid_fines,
                        'active_reservations': active_reservations,
                        'max_books_allowed': student.max_books_allowed,
                        'available_catalog_books': Book.objects.filter(available_copies__gt=0).count(),
                    },
                    'active_issues': BookIssueSerializer(active_issues[:6], many=True, context={'request': request}).data,
                    'recent_transactions': TransactionSerializer(recent_txs, many=True).data,
                }
            )

        # Admin & Librarian Dashboard
        today = timezone.localdate()
        book_agg = Book.objects.aggregate(
            total_titles=Count('id'),
            total_copies=Coalesce(Sum('total_copies'), 0),
            available_copies=Coalesce(Sum('available_copies'), 0),
        )
        available_titles = Book.objects.filter(available_copies__gt=0).count()
        issued_books = BookIssue.objects.filter(status__in=[BookIssue.Status.ISSUED, BookIssue.Status.OVERDUE]).count()
        overdue_books = BookIssue.objects.filter(status=BookIssue.Status.OVERDUE).count()
        total_students = Student.objects.filter(is_active_member=True).count()
        pending_reservations = Reservation.objects.filter(status=Reservation.Status.PENDING).count()

        fine_agg = Fine.objects.aggregate(
            collected=Coalesce(Sum('paid_amount'), Decimal('0.00')),
            outstanding=Coalesce(
                Sum(F('amount') - F('paid_amount'), filter=Q(status__in=[Fine.Status.UNPAID, Fine.Status.PARTIAL])),
                Decimal('0.00'),
            ),
        )

        # Monthly circulation chart (last 6 months)
        six_months_ago = (today.replace(day=1) - timedelta(days=150)).replace(day=1)
        monthly_issues = (
            BookIssue.objects.filter(issue_date__gte=six_months_ago)
            .annotate(month=TruncMonth('issue_date'))
            .values('month')
            .annotate(issued=Count('id'))
            .order_by('month')
        )
        monthly_returns = (
            BookReturn.objects.filter(return_date__gte=six_months_ago)
            .annotate(month=TruncMonth('return_date'))
            .values('month')
            .annotate(returned=Count('id'))
            .order_by('month')
        )

        month_map = {}
        for row in monthly_issues:
            key = row['month'].strftime('%Y-%m')
            month_map[key] = {'month': row['month'].strftime('%b %Y'), 'issued': row['issued'], 'returned': 0}
        for row in monthly_returns:
            key = row['month'].strftime('%Y-%m')
            if key not in month_map:
                month_map[key] = {'month': row['month'].strftime('%b %Y'), 'issued': 0, 'returned': row['returned']}
            else:
                month_map[key]['returned'] = row['returned']

        monthly_chart = [month_map[k] for k in sorted(month_map.keys())]

        category_distribution = list(
            Category.objects.annotate(
                books_count=Count('books', distinct=True),
                copies_count=Coalesce(Sum('books__total_copies'), 0),
            )
            .values('id', 'name', 'books_count', 'copies_count')
            .order_by('-books_count')[:8]
        )

        recent_transactions = Transaction.objects.select_related(
            'student', 'student__user', 'book', 'performed_by'
        )[:10]
        overdue_list = BookIssue.objects.filter(status=BookIssue.Status.OVERDUE).select_related(
            'book', 'book__author', 'book__category', 'student', 'student__user'
        )[:6]

        return Response(
            {
                'role': user.role,
                'stats': {
                    'total_books': book_agg['total_titles'],
                    'total_copies': book_agg['total_copies'],
                    'available_books': available_titles,
                    'available_copies': book_agg['available_copies'],
                    'issued_books': issued_books,
                    'total_students': total_students,
                    'overdue_books': overdue_books,
                    'total_fines_collected': fine_agg['collected'],
                    'outstanding_fines': fine_agg['outstanding'],
                    'pending_reservations': pending_reservations,
                },
                'monthly_circulation': monthly_chart,
                'category_distribution': category_distribution,
                'recent_transactions': TransactionSerializer(recent_transactions, many=True).data,
                'overdue_issues': BookIssueSerializer(overdue_list, many=True).data,
            }
        )


class ReportsView(APIView):
    permission_classes = [IsAdminOrLibrarian]

    def get(self, request):
        sync_overdue_and_expired()
        today = timezone.localdate()
        period = request.query_params.get('period', 'monthly').lower()

        if period == 'daily':
            start_date = today
        elif period == 'weekly':
            start_date = today - timedelta(days=6)
        else:
            period = 'monthly'
            start_date = today - timedelta(days=29)

        custom_start = request.query_params.get('start_date')
        custom_end = request.query_params.get('end_date')
        end_date = today
        if custom_start:
            try:
                start_date = timezone.datetime.strptime(custom_start, '%Y-%m-%d').date()
            except ValueError:
                pass
        if custom_end:
            try:
                end_date = timezone.datetime.strptime(custom_end, '%Y-%m-%d').date()
            except ValueError:
                pass

        issues_in_range = BookIssue.objects.filter(issue_date__range=(start_date, end_date))
        returns_in_range = BookReturn.objects.filter(return_date__range=(start_date, end_date))
        fines_assessed_in_range = Fine.objects.filter(issued_date__range=(start_date, end_date))
        fines_collected_in_range = Transaction.objects.filter(
            transaction_type=Transaction.TransactionType.FINE_PAID,
            timestamp__date__range=(start_date, end_date),
        )

        # Most borrowed books (overall & in period)
        most_borrowed_books = list(
            Book.objects.annotate(
                borrow_count=Count('issues', filter=Q(issues__issue_date__range=(start_date, end_date))),
                total_borrow_count=Count('issues'),
            )
            .filter(total_borrow_count__gt=0)
            .select_related('author', 'category')
            .values(
                'id',
                'title',
                'isbn',
                'author__name',
                'category__name',
                'total_copies',
                'available_copies',
                'borrow_count',
                'total_borrow_count',
            )
            .order_by('-borrow_count', '-total_borrow_count')[:10]
        )

        # Overdue books report
        overdue_issues = BookIssue.objects.filter(status=BookIssue.Status.OVERDUE).select_related(
            'book', 'book__author', 'book__category', 'student', 'student__user'
        )

        # Student borrowing report
        student_borrowing_report = list(
            Student.objects.select_related('user')
            .annotate(
                issues_in_period=Count('issues', filter=Q(issues__issue_date__range=(start_date, end_date)), distinct=True),
                total_issues=Count('issues', distinct=True),
                active_issues=Count(
                    'issues',
                    filter=Q(issues__status__in=[BookIssue.Status.ISSUED, BookIssue.Status.OVERDUE]),
                    distinct=True,
                ),
                overdue_count=Count('issues', filter=Q(issues__status=BookIssue.Status.OVERDUE), distinct=True),
                total_fines=Coalesce(Sum('fines__amount'), Decimal('0.00')),
                fines_paid=Coalesce(Sum('fines__paid_amount'), Decimal('0.00')),
            )
            .filter(Q(total_issues__gt=0) | Q(active_issues__gt=0))
            .values(
                'id',
                'student_id',
                'user__first_name',
                'user__last_name',
                'user__email',
                'department',
                'issues_in_period',
                'total_issues',
                'active_issues',
                'overdue_count',
                'total_fines',
                'fines_paid',
            )
            .order_by('-issues_in_period', '-total_issues')[:15]
        )

        # Fine collection report
        fine_records = Fine.objects.filter(issued_date__range=(start_date, end_date)).select_related(
            'student', 'student__user', 'book_issue__book', 'collected_by'
        )

        # Daily activity breakdown within range
        daily_issues = (
            issues_in_range.values('issue_date')
            .annotate(count=Count('id'))
            .order_by('issue_date')
        )
        daily_returns = (
            returns_in_range.values('return_date')
            .annotate(count=Count('id'))
            .order_by('return_date')
        )
        daily_fines = (
            fines_collected_in_range.annotate(day=TruncDate('timestamp'))
            .values('day')
            .annotate(amount=Coalesce(Sum('amount'), Decimal('0.00')))
            .order_by('day')
        )

        trend_map = {}
        for row in daily_issues:
            d = row['issue_date'].isoformat()
            trend_map.setdefault(d, {'date': d, 'issued': 0, 'returned': 0, 'fines_collected': 0.0})
            trend_map[d]['issued'] = row['count']
        for row in daily_returns:
            d = row['return_date'].isoformat()
            trend_map.setdefault(d, {'date': d, 'issued': 0, 'returned': 0, 'fines_collected': 0.0})
            trend_map[d]['returned'] = row['count']
        for row in daily_fines:
            d = row['day'].isoformat()
            trend_map.setdefault(d, {'date': d, 'issued': 0, 'returned': 0, 'fines_collected': 0.0})
            trend_map[d]['fines_collected'] = float(row['amount'])

        return Response(
            {
                'period': period,
                'start_date': start_date.isoformat(),
                'end_date': end_date.isoformat(),
                'summary': {
                    'books_issued': issues_in_range.count(),
                    'books_returned': returns_in_range.count(),
                    'currently_overdue': overdue_issues.count(),
                    'fines_assessed': fines_assessed_in_range.aggregate(
                        total=Coalesce(Sum('amount'), Decimal('0.00'))
                    )['total'],
                    'fines_collected': fines_collected_in_range.aggregate(
                        total=Coalesce(Sum('amount'), Decimal('0.00'))
                    )['total'],
                },
                'daily_trend': [trend_map[k] for k in sorted(trend_map.keys())],
                'most_borrowed_books': most_borrowed_books,
                'overdue_books': BookIssueSerializer(overdue_issues, many=True).data,
                'student_borrowing_report': student_borrowing_report,
                'fine_collection_report': FineSerializer(fine_records, many=True).data,
            }
        )
