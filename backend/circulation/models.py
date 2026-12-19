import uuid
from decimal import Decimal
from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.validators import MinValueValidator
from django.db import models
from django.db.models import F, Q
from django.utils import timezone

from accounts.models import Student, User
from catalog.models import Book


class BookIssue(models.Model):
    """Represents a book issued to a student."""

    class Status(models.TextChoices):
        ISSUED = 'ISSUED', 'Issued'
        RETURNED = 'RETURNED', 'Returned'
        OVERDUE = 'OVERDUE', 'Overdue'
        LOST = 'LOST', 'Lost'

    book = models.ForeignKey(
        Book,
        on_delete=models.PROTECT,
        related_name='issues',
    )
    student = models.ForeignKey(
        Student,
        on_delete=models.PROTECT,
        related_name='issues',
    )
    issued_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        related_name='issued_books',
    )
    issue_date = models.DateField(default=timezone.localdate)
    due_date = models.DateField()
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.ISSUED,
        db_index=True,
    )
    notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-issue_date', '-created_at']
        constraints = [
            models.CheckConstraint(
                condition=Q(due_date__gte=F('issue_date')),
                name='issue_due_date_gte_issue_date',
            ),
        ]

    def clean(self):
        if self.due_date and self.issue_date and self.due_date < self.issue_date:
            raise ValidationError({'due_date': 'Due date cannot be earlier than issue date.'})

    @property
    def is_overdue(self) -> bool:
        if self.status == self.Status.RETURNED:
            return False
        return timezone.localdate() > self.due_date

    @property
    def overdue_days(self) -> int:
        if self.status == self.Status.RETURNED:
            return getattr(getattr(self, 'book_return', None), 'overdue_days', 0)
        today = timezone.localdate()
        return max(0, (today - self.due_date).days)

    @property
    def estimated_fine(self) -> Decimal:
        rate = Decimal(str(getattr(settings, 'LIBRARY_FINE_PER_DAY', 2.00)))
        return (Decimal(self.overdue_days) * rate).quantize(Decimal('0.01'))

    def __str__(self) -> str:
        return f'{self.book.title} -> {self.student.student_id} ({self.status})'


class BookReturn(models.Model):
    """Records the return of an issued book."""

    class Condition(models.TextChoices):
        GOOD = 'GOOD', 'Good'
        FAIR = 'FAIR', 'Fair'
        DAMAGED = 'DAMAGED', 'Damaged'
        LOST = 'LOST', 'Lost'

    book_issue = models.OneToOneField(
        BookIssue,
        on_delete=models.CASCADE,
        related_name='book_return',
    )
    received_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        related_name='received_returns',
    )
    return_date = models.DateField(default=timezone.localdate)
    condition = models.CharField(
        max_length=20,
        choices=Condition.choices,
        default=Condition.GOOD,
    )
    overdue_days = models.PositiveIntegerField(default=0)
    fine_amount = models.DecimalField(
        max_digits=8,
        decimal_places=2,
        default=Decimal('0.00'),
        validators=[MinValueValidator(Decimal('0.00'))],
    )
    notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-return_date', '-created_at']

    def __str__(self) -> str:
        return f'Return: {self.book_issue.book.title} ({self.return_date})'


class Reservation(models.Model):
    """Represents a student's reservation request for a book."""

    class Status(models.TextChoices):
        PENDING = 'PENDING', 'Pending'
        APPROVED = 'APPROVED', 'Approved'
        FULFILLED = 'FULFILLED', 'Fulfilled'
        CANCELLED = 'CANCELLED', 'Cancelled'
        EXPIRED = 'EXPIRED', 'Expired'

    book = models.ForeignKey(
        Book,
        on_delete=models.CASCADE,
        related_name='reservations',
    )
    student = models.ForeignKey(
        Student,
        on_delete=models.CASCADE,
        related_name='reservations',
    )
    reservation_date = models.DateTimeField(auto_now_add=True)
    expiry_date = models.DateField()
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.PENDING,
        db_index=True,
    )
    handled_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='handled_reservations',
    )
    notes = models.TextField(blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-reservation_date']

    def __str__(self) -> str:
        return f'{self.book.title} reserved by {self.student.student_id} ({self.status})'


class Fine(models.Model):
    """Tracks fines assessed to students for overdue, damaged, or lost books."""

    class Status(models.TextChoices):
        UNPAID = 'UNPAID', 'Unpaid'
        PARTIAL = 'PARTIAL', 'Partially Paid'
        PAID = 'PAID', 'Paid'
        WAIVED = 'WAIVED', 'Waived'

    student = models.ForeignKey(
        Student,
        on_delete=models.CASCADE,
        related_name='fines',
    )
    book_issue = models.ForeignKey(
        BookIssue,
        on_delete=models.CASCADE,
        related_name='fines',
    )
    book_return = models.ForeignKey(
        BookReturn,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='fines',
    )
    amount = models.DecimalField(
        max_digits=8,
        decimal_places=2,
        validators=[MinValueValidator(Decimal('0.00'))],
    )
    paid_amount = models.DecimalField(
        max_digits=8,
        decimal_places=2,
        default=Decimal('0.00'),
        validators=[MinValueValidator(Decimal('0.00'))],
    )
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.UNPAID,
        db_index=True,
    )
    reason = models.CharField(max_length=255, default='Overdue book return')
    issued_date = models.DateField(default=timezone.localdate)
    paid_date = models.DateField(null=True, blank=True)
    collected_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='collected_fines',
    )
    notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-issued_date', '-created_at']
        constraints = [
            models.CheckConstraint(condition=Q(amount__gte=0), name='fine_amount_non_negative'),
            models.CheckConstraint(condition=Q(paid_amount__gte=0), name='fine_paid_non_negative'),
            models.CheckConstraint(condition=Q(paid_amount__lte=F('amount')), name='fine_paid_lte_amount'),
        ]

    @property
    def balance(self) -> Decimal:
        if self.status == self.Status.WAIVED:
            return Decimal('0.00')
        return max(Decimal('0.00'), self.amount - self.paid_amount)

    def __str__(self) -> str:
        return f'Fine ${self.amount} - {self.student.student_id} ({self.status})'


class Transaction(models.Model):
    """Audit log of all library circulation, reservation, and fine events."""

    class TransactionType(models.TextChoices):
        ISSUE = 'ISSUE', 'Book Issued'
        RETURN = 'RETURN', 'Book Returned'
        RESERVATION = 'RESERVATION', 'Book Reserved'
        FINE_ASSESSED = 'FINE_ASSESSED', 'Fine Assessed'
        FINE_PAID = 'FINE_PAID', 'Fine Paid'
        FINE_WAIVED = 'FINE_WAIVED', 'Fine Waived'

    reference_code = models.CharField(max_length=40, unique=True, blank=True)
    transaction_type = models.CharField(
        max_length=30,
        choices=TransactionType.choices,
        db_index=True,
    )
    student = models.ForeignKey(
        Student,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='transactions',
    )
    book = models.ForeignKey(
        Book,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='transactions',
    )
    book_issue = models.ForeignKey(
        BookIssue,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='transactions',
    )
    fine = models.ForeignKey(
        Fine,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='transactions',
    )
    performed_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        related_name='performed_transactions',
    )
    amount = models.DecimalField(
        max_digits=8,
        decimal_places=2,
        default=Decimal('0.00'),
    )
    description = models.TextField()
    timestamp = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ['-timestamp']

    def save(self, *args, **kwargs):
        if not self.reference_code:
            self.reference_code = f'TXN-{uuid.uuid4().hex[:10].upper()}'
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f'{self.reference_code} ({self.transaction_type})'
