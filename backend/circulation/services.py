from datetime import timedelta
from decimal import Decimal

from django.conf import settings
from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from accounts.models import Student
from catalog.models import Book
from .models import BookIssue, BookReturn, Fine, Reservation, Transaction


def sync_overdue_and_expired() -> None:
    """Synchronize overdue issues and expired reservations against today's date."""
    today = timezone.localdate()
    BookIssue.objects.filter(
        status=BookIssue.Status.ISSUED,
        due_date__lt=today,
    ).update(status=BookIssue.Status.OVERDUE)

    Reservation.objects.filter(
        status__in=[Reservation.Status.PENDING, Reservation.Status.APPROVED],
        expiry_date__lt=today,
    ).update(status=Reservation.Status.EXPIRED)


@transaction.atomic
def issue_book(
    *,
    book_id: int,
    student_id: int,
    issued_by,
    issue_date=None,
    due_date=None,
    notes: str = '',
) -> BookIssue:
    today = timezone.localdate()
    issue_date = issue_date or today
    default_days = int(getattr(settings, 'LIBRARY_DEFAULT_LOAN_DAYS', 14))
    due_date = due_date or (issue_date + timedelta(days=default_days))

    if due_date < issue_date:
        raise ValidationError({'due_date': 'Due date cannot be earlier than issue date.'})

    try:
        book = Book.objects.select_for_update().get(pk=book_id)
    except Book.DoesNotExist:
        raise ValidationError({'book': 'Selected book does not exist.'})

    try:
        student = Student.objects.select_for_update().select_related('user').get(pk=student_id)
    except Student.DoesNotExist:
        raise ValidationError({'student': 'Selected student does not exist.'})

    if not student.is_active_member or not student.user.is_active:
        raise ValidationError({'student': 'Student membership is inactive and cannot borrow books.'})

    active_count = BookIssue.objects.filter(
        student=student,
        status__in=[BookIssue.Status.ISSUED, BookIssue.Status.OVERDUE],
    ).count()
    if active_count >= student.max_books_allowed:
        raise ValidationError(
            {
                'student': (
                    f'Student has reached the maximum borrowing limit '
                    f'({student.max_books_allowed} books).'
                )
            }
        )

    already_borrowed = BookIssue.objects.filter(
        student=student,
        book=book,
        status__in=[BookIssue.Status.ISSUED, BookIssue.Status.OVERDUE],
    ).exists()
    if already_borrowed:
        raise ValidationError({'book': 'This student already has an active issue for this book.'})

    if book.available_copies <= 0:
        raise ValidationError({'book': 'No available copies of this book remain in stock.'})

    book.available_copies -= 1
    book.save(update_fields=['available_copies', 'updated_at'])

    initial_status = BookIssue.Status.OVERDUE if due_date < today else BookIssue.Status.ISSUED
    book_issue = BookIssue.objects.create(
        book=book,
        student=student,
        issued_by=issued_by,
        issue_date=issue_date,
        due_date=due_date,
        status=initial_status,
        notes=notes,
    )

    # Auto-fulfill any pending/approved reservation for this student and book
    Reservation.objects.filter(
        book=book,
        student=student,
        status__in=[Reservation.Status.PENDING, Reservation.Status.APPROVED],
    ).update(status=Reservation.Status.FULFILLED, handled_by=issued_by)

    Transaction.objects.create(
        transaction_type=Transaction.TransactionType.ISSUE,
        student=student,
        book=book,
        book_issue=book_issue,
        performed_by=issued_by,
        description=f'Issued "{book.title}" to {student.user.full_name} ({student.student_id}), due {due_date}.',
    )
    return book_issue


@transaction.atomic
def return_book(
    *,
    issue_id: int,
    received_by,
    return_date=None,
    condition: str = BookReturn.Condition.GOOD,
    damage_fee: Decimal = Decimal('0.00'),
    notes: str = '',
) -> BookReturn:
    return_date = return_date or timezone.localdate()

    try:
        book_issue = (
            BookIssue.objects.select_for_update()
            .select_related('book', 'student', 'student__user')
            .get(pk=issue_id)
        )
    except BookIssue.DoesNotExist:
        raise ValidationError({'book_issue': 'Issue record not found.'})

    if book_issue.status in (BookIssue.Status.RETURNED, BookIssue.Status.LOST):
        raise ValidationError({'book_issue': 'This book issue has already been closed.'})

    if return_date < book_issue.issue_date:
        raise ValidationError({'return_date': 'Return date cannot be earlier than the issue date.'})

    book = Book.objects.select_for_update().get(pk=book_issue.book_id)

    overdue_days = max(0, (return_date - book_issue.due_date).days)
    fine_per_day = Decimal(str(getattr(settings, 'LIBRARY_FINE_PER_DAY', 2.00)))
    overdue_fine = (Decimal(overdue_days) * fine_per_day).quantize(Decimal('0.01'))
    damage_fee = Decimal(damage_fee or '0.00').quantize(Decimal('0.01'))
    if damage_fee < 0:
        raise ValidationError({'damage_fee': 'Damage fee cannot be negative.'})

    total_fine = (overdue_fine + damage_fee).quantize(Decimal('0.01'))

    book_return = BookReturn.objects.create(
        book_issue=book_issue,
        received_by=received_by,
        return_date=return_date,
        condition=condition,
        overdue_days=overdue_days,
        fine_amount=total_fine,
        notes=notes,
    )

    if condition == BookReturn.Condition.LOST:
        book_issue.status = BookIssue.Status.LOST
    else:
        book_issue.status = BookIssue.Status.RETURNED
        if book.available_copies < book.total_copies:
            book.available_copies += 1
            book.save(update_fields=['available_copies', 'updated_at'])

    book_issue.save(update_fields=['status', 'updated_at'])

    Transaction.objects.create(
        transaction_type=Transaction.TransactionType.RETURN,
        student=book_issue.student,
        book=book,
        book_issue=book_issue,
        performed_by=received_by,
        description=(
            f'Returned "{book.title}" from {book_issue.student.user.full_name} '
            f'({book_issue.student.student_id}) in {condition} condition.'
        ),
    )

    if total_fine > 0:
        reasons = []
        if overdue_days > 0:
            reasons.append(f'{overdue_days} day(s) overdue (${overdue_fine})')
        if damage_fee > 0:
            reasons.append(f'{condition.lower()} book fee (${damage_fee})')
        reason_text = ' + '.join(reasons) if reasons else 'Library fine'

        fine = Fine.objects.create(
            student=book_issue.student,
            book_issue=book_issue,
            book_return=book_return,
            amount=total_fine,
            reason=reason_text,
            issued_date=return_date,
        )
        Transaction.objects.create(
            transaction_type=Transaction.TransactionType.FINE_ASSESSED,
            student=book_issue.student,
            book=book,
            book_issue=book_issue,
            fine=fine,
            performed_by=received_by,
            amount=total_fine,
            description=f'Fine of ${total_fine} assessed to {book_issue.student.student_id}: {reason_text}.',
        )

    return book_return


@transaction.atomic
def record_fine_payment(
    *,
    fine_id: int,
    amount: Decimal,
    collected_by,
    notes: str = '',
) -> Fine:
    try:
        fine = Fine.objects.select_for_update().select_related('student', 'student__user', 'book_issue__book').get(pk=fine_id)
    except Fine.DoesNotExist:
        raise ValidationError({'fine': 'Fine record not found.'})

    if fine.status in (Fine.Status.PAID, Fine.Status.WAIVED):
        raise ValidationError({'amount': f'This fine is already {fine.status.lower()}.'})

    amount = Decimal(amount).quantize(Decimal('0.01'))
    if amount <= 0:
        raise ValidationError({'amount': 'Payment amount must be greater than zero.'})

    if amount > fine.balance:
        raise ValidationError({'amount': f'Payment exceeds remaining balance (${fine.balance}).'})

    fine.paid_amount = (fine.paid_amount + amount).quantize(Decimal('0.01'))
    fine.collected_by = collected_by
    if notes:
        fine.notes = notes
    if fine.paid_amount >= fine.amount:
        fine.status = Fine.Status.PAID
        fine.paid_date = timezone.localdate()
    else:
        fine.status = Fine.Status.PARTIAL
    fine.save()

    Transaction.objects.create(
        transaction_type=Transaction.TransactionType.FINE_PAID,
        student=fine.student,
        book=fine.book_issue.book,
        book_issue=fine.book_issue,
        fine=fine,
        performed_by=collected_by,
        amount=amount,
        description=f'Collected ${amount} fine payment from {fine.student.user.full_name} ({fine.student.student_id}).',
    )
    return fine


@transaction.atomic
def waive_fine(*, fine_id: int, waived_by, notes: str = '') -> Fine:
    try:
        fine = Fine.objects.select_for_update().select_related('student', 'student__user', 'book_issue__book').get(pk=fine_id)
    except Fine.DoesNotExist:
        raise ValidationError({'fine': 'Fine record not found.'})

    if fine.status in (Fine.Status.PAID, Fine.Status.WAIVED):
        raise ValidationError({'detail': f'This fine is already {fine.status.lower()}.'})

    waived_balance = fine.balance
    fine.status = Fine.Status.WAIVED
    fine.collected_by = waived_by
    fine.paid_date = timezone.localdate()
    if notes:
        fine.notes = notes
    fine.save()

    Transaction.objects.create(
        transaction_type=Transaction.TransactionType.FINE_WAIVED,
        student=fine.student,
        book=fine.book_issue.book,
        book_issue=fine.book_issue,
        fine=fine,
        performed_by=waived_by,
        amount=waived_balance,
        description=f'Waived remaining ${waived_balance} fine for {fine.student.user.full_name} ({fine.student.student_id}).',
    )
    return fine


@transaction.atomic
def create_reservation(*, book_id: int, student: Student, performed_by, notes: str = '') -> Reservation:
    if not student.is_active_member or not student.user.is_active:
        raise ValidationError({'student': 'Inactive students cannot reserve books.'})

    try:
        book = Book.objects.get(pk=book_id)
    except Book.DoesNotExist:
        raise ValidationError({'book': 'Selected book does not exist.'})

    if BookIssue.objects.filter(
        book=book,
        student=student,
        status__in=[BookIssue.Status.ISSUED, BookIssue.Status.OVERDUE],
    ).exists():
        raise ValidationError({'book': 'You currently have this book issued.'})

    if Reservation.objects.filter(
        book=book,
        student=student,
        status__in=[Reservation.Status.PENDING, Reservation.Status.APPROVED],
    ).exists():
        raise ValidationError({'book': 'An active reservation already exists for this book.'})

    days = int(getattr(settings, 'LIBRARY_RESERVATION_DAYS', 3))
    expiry_date = timezone.localdate() + timedelta(days=days)

    reservation = Reservation.objects.create(
        book=book,
        student=student,
        expiry_date=expiry_date,
        notes=notes,
    )

    Transaction.objects.create(
        transaction_type=Transaction.TransactionType.RESERVATION,
        student=student,
        book=book,
        performed_by=performed_by,
        description=f'{student.user.full_name} ({student.student_id}) reserved "{book.title}" (expires {expiry_date}).',
    )
    return reservation
