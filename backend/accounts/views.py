from django.db.models import Count, F, Q, Sum
from django.db.models.functions import Coalesce
from django.utils import timezone
from decimal import Decimal
from rest_framework import generics, status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView

from circulation.models import BookIssue, Fine
from circulation.serializers import BookIssueSerializer, FineSerializer
from .models import Librarian, Student, User
from .permissions import IsAdmin, IsAdminOrLibrarian
from .serializers import (
    ChangePasswordSerializer,
    CustomTokenObtainPairSerializer,
    LibrarianCreateUpdateSerializer,
    LibrarianSerializer,
    ProfileUpdateSerializer,
    StudentCreateUpdateSerializer,
    StudentRegistrationSerializer,
    StudentSerializer,
    UserSerializer,
)


class LoginView(TokenObtainPairView):
    permission_classes = [AllowAny]
    serializer_class = CustomTokenObtainPairSerializer


class RegisterStudentView(generics.CreateAPIView):
    permission_classes = [AllowAny]
    serializer_class = StudentRegistrationSerializer

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        refresh = RefreshToken.for_user(user)
        return Response(
            {
                'message': 'Registration successful.',
                'user': UserSerializer(user).data,
                'access': str(refresh.access_token),
                'refresh': str(refresh),
            },
            status=status.HTTP_201_CREATED,
        )


class LogoutView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        refresh_token = request.data.get('refresh')
        if refresh_token:
            try:
                token = RefreshToken(refresh_token)
                token.blacklist()
            except Exception:
                pass
        return Response({'message': 'Logged out successfully.'}, status=status.HTTP_200_OK)


class MeView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(UserSerializer(request.user).data)

    def patch(self, request):
        serializer = ProfileUpdateSerializer(request.user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        return Response(UserSerializer(user).data)


class ChangePasswordView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = ChangePasswordSerializer(data=request.data, context={'request': request})
        serializer.is_valid(raise_exception=True)
        request.user.set_password(serializer.validated_data['new_password'])
        request.user.save()
        return Response({'message': 'Password updated successfully.'})


class StudentViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAdminOrLibrarian]

    def get_queryset(self):
        today = timezone.localdate()
        qs = (
            Student.objects.select_related('user')
            .annotate(
                active_issues_count=Count(
                    'issues',
                    filter=Q(issues__status__in=[BookIssue.Status.ISSUED, BookIssue.Status.OVERDUE]),
                    distinct=True,
                ),
                overdue_issues_count=Count(
                    'issues',
                    filter=Q(
                        issues__status__in=[BookIssue.Status.ISSUED, BookIssue.Status.OVERDUE],
                        issues__due_date__lt=today,
                    ),
                    distinct=True,
                ),
                unpaid_fines_total=Coalesce(
                    Sum(
                        F('fines__amount') - F('fines__paid_amount'),
                        filter=Q(fines__status__in=[Fine.Status.UNPAID, Fine.Status.PARTIAL]),
                    ),
                    Decimal('0.00'),
                ),
            )
            .order_by('-created_at')
        )
        search = self.request.query_params.get('search', '').strip()
        if search:
            qs = qs.filter(
                Q(student_id__icontains=search)
                | Q(user__first_name__icontains=search)
                | Q(user__last_name__icontains=search)
                | Q(user__email__icontains=search)
                | Q(user__username__icontains=search)
                | Q(department__icontains=search)
            )
        department = self.request.query_params.get('department', '').strip()
        if department:
            qs = qs.filter(department__iexact=department)
        is_active = self.request.query_params.get('is_active')
        if is_active in ('true', 'false'):
            qs = qs.filter(is_active_member=(is_active == 'true'))
        return qs

    def get_serializer_class(self):
        if self.action in ('create', 'update', 'partial_update'):
            return StudentCreateUpdateSerializer
        return StudentSerializer

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        student = serializer.save()
        return Response(StudentSerializer(student).data, status=status.HTTP_201_CREATED)

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop('partial', False)
        instance = self.get_object()
        serializer = self.get_serializer(instance, data=request.data, partial=partial)
        serializer.is_valid(raise_exception=True)
        student = serializer.save()
        return Response(StudentSerializer(student).data)

    def destroy(self, request, *args, **kwargs):
        student = self.get_object()
        if student.issues.filter(status__in=[BookIssue.Status.ISSUED, BookIssue.Status.OVERDUE]).exists():
            return Response(
                {'detail': 'Cannot delete student with active or overdue book issues.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if student.fines.filter(status__in=[Fine.Status.UNPAID, Fine.Status.PARTIAL]).exists():
            return Response(
                {'detail': 'Cannot delete student with unpaid fines.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        user = student.user
        student.delete()
        user.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

    @action(detail=True, methods=['get'])
    def history(self, request, pk=None):
        student = self.get_object()
        issues = (
            BookIssue.objects.filter(student=student)
            .select_related('book', 'book__author', 'issued_by', 'book_return')
            .order_by('-issue_date', '-created_at')
        )
        fines = Fine.objects.filter(student=student).select_related('book_issue__book')
        return Response(
            {
                'student': StudentSerializer(student).data,
                'issues': BookIssueSerializer(issues, many=True, context={'request': request}).data,
                'fines': FineSerializer(fines, many=True).data,
            }
        )


class LibrarianViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAdmin]

    def get_queryset(self):
        qs = Librarian.objects.select_related('user').order_by('-created_at')
        search = self.request.query_params.get('search', '').strip()
        if search:
            qs = qs.filter(
                Q(employee_id__icontains=search)
                | Q(user__first_name__icontains=search)
                | Q(user__last_name__icontains=search)
                | Q(user__email__icontains=search)
                | Q(department__icontains=search)
            )
        shift = self.request.query_params.get('shift', '').strip()
        if shift:
            qs = qs.filter(shift=shift)
        return qs

    def get_serializer_class(self):
        if self.action in ('create', 'update', 'partial_update'):
            return LibrarianCreateUpdateSerializer
        return LibrarianSerializer

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        librarian = serializer.save()
        return Response(LibrarianSerializer(librarian).data, status=status.HTTP_201_CREATED)

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop('partial', False)
        instance = self.get_object()
        serializer = self.get_serializer(instance, data=request.data, partial=partial)
        serializer.is_valid(raise_exception=True)
        librarian = serializer.save()
        return Response(LibrarianSerializer(librarian).data)

    def destroy(self, request, *args, **kwargs):
        librarian = self.get_object()
        user = librarian.user
        librarian.delete()
        user.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
