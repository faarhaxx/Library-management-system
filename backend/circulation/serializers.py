from decimal import Decimal
from rest_framework import serializers

from .models import BookIssue, BookReturn, Fine, Reservation, Transaction


class BookReturnSerializer(serializers.ModelSerializer):
    received_by_name = serializers.CharField(source='received_by.full_name', read_only=True, default='')

    class Meta:
        model = BookReturn
        fields = [
            'id',
            'book_issue',
            'received_by',
            'received_by_name',
            'return_date',
            'condition',
            'overdue_days',
            'fine_amount',
            'notes',
            'created_at',
        ]


class BookIssueSerializer(serializers.ModelSerializer):
    book_title = serializers.CharField(source='book.title', read_only=True)
    book_isbn = serializers.CharField(source='book.isbn', read_only=True)
    author_name = serializers.CharField(source='book.author.name', read_only=True)
    category_name = serializers.CharField(source='book.category.name', read_only=True)
    student_code = serializers.CharField(source='student.student_id', read_only=True)
    student_name = serializers.CharField(source='student.user.full_name', read_only=True)
    student_email = serializers.EmailField(source='student.user.email', read_only=True)
    issued_by_name = serializers.CharField(source='issued_by.full_name', read_only=True, default='')
    is_overdue = serializers.ReadOnlyField()
    overdue_days = serializers.ReadOnlyField()
    estimated_fine = serializers.ReadOnlyField()
    book_return = BookReturnSerializer(read_only=True)

    class Meta:
        model = BookIssue
        fields = [
            'id',
            'book',
            'book_title',
            'book_isbn',
            'author_name',
            'category_name',
            'student',
            'student_code',
            'student_name',
            'student_email',
            'issued_by',
            'issued_by_name',
            'issue_date',
            'due_date',
            'status',
            'is_overdue',
            'overdue_days',
            'estimated_fine',
            'notes',
            'book_return',
            'created_at',
        ]


class IssueBookInputSerializer(serializers.Serializer):
    book = serializers.IntegerField()
    student = serializers.IntegerField()
    issue_date = serializers.DateField(required=False)
    due_date = serializers.DateField(required=False)
    notes = serializers.CharField(required=False, allow_blank=True, default='')


class ReturnBookInputSerializer(serializers.Serializer):
    return_date = serializers.DateField(required=False)
    condition = serializers.ChoiceField(
        choices=BookReturn.Condition.choices,
        default=BookReturn.Condition.GOOD,
    )
    damage_fee = serializers.DecimalField(
        max_digits=8,
        decimal_places=2,
        required=False,
        default=Decimal('0.00'),
    )
    notes = serializers.CharField(required=False, allow_blank=True, default='')


class ReservationSerializer(serializers.ModelSerializer):
    book_title = serializers.CharField(source='book.title', read_only=True)
    book_isbn = serializers.CharField(source='book.isbn', read_only=True)
    book_available_copies = serializers.IntegerField(source='book.available_copies', read_only=True)
    author_name = serializers.CharField(source='book.author.name', read_only=True)
    student_code = serializers.CharField(source='student.student_id', read_only=True)
    student_name = serializers.CharField(source='student.user.full_name', read_only=True)
    handled_by_name = serializers.CharField(source='handled_by.full_name', read_only=True, default='')

    class Meta:
        model = Reservation
        fields = [
            'id',
            'book',
            'book_title',
            'book_isbn',
            'book_available_copies',
            'author_name',
            'student',
            'student_code',
            'student_name',
            'reservation_date',
            'expiry_date',
            'status',
            'handled_by',
            'handled_by_name',
            'notes',
        ]


class ReservationCreateSerializer(serializers.Serializer):
    book = serializers.IntegerField()
    student = serializers.IntegerField(required=False)
    notes = serializers.CharField(required=False, allow_blank=True, default='')


class FineSerializer(serializers.ModelSerializer):
    student_code = serializers.CharField(source='student.student_id', read_only=True)
    student_name = serializers.CharField(source='student.user.full_name', read_only=True)
    book_title = serializers.CharField(source='book_issue.book.title', read_only=True)
    book_isbn = serializers.CharField(source='book_issue.book.isbn', read_only=True)
    collected_by_name = serializers.CharField(source='collected_by.full_name', read_only=True, default='')
    balance = serializers.ReadOnlyField()

    class Meta:
        model = Fine
        fields = [
            'id',
            'student',
            'student_code',
            'student_name',
            'book_issue',
            'book_title',
            'book_isbn',
            'book_return',
            'amount',
            'paid_amount',
            'balance',
            'status',
            'reason',
            'issued_date',
            'paid_date',
            'collected_by',
            'collected_by_name',
            'notes',
            'created_at',
        ]


class FinePaymentInputSerializer(serializers.Serializer):
    amount = serializers.DecimalField(max_digits=8, decimal_places=2)
    notes = serializers.CharField(required=False, allow_blank=True, default='')


class TransactionSerializer(serializers.ModelSerializer):
    student_code = serializers.CharField(source='student.student_id', read_only=True, default='')
    student_name = serializers.CharField(source='student.user.full_name', read_only=True, default='')
    book_title = serializers.CharField(source='book.title', read_only=True, default='')
    performed_by_name = serializers.CharField(source='performed_by.full_name', read_only=True, default='')

    class Meta:
        model = Transaction
        fields = [
            'id',
            'reference_code',
            'transaction_type',
            'student',
            'student_code',
            'student_name',
            'book',
            'book_title',
            'book_issue',
            'fine',
            'performed_by',
            'performed_by_name',
            'amount',
            'description',
            'timestamp',
        ]
