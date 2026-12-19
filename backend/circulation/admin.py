from django.contrib import admin

from .models import BookIssue, BookReturn, Fine, Reservation, Transaction


@admin.register(BookIssue)
class BookIssueAdmin(admin.ModelAdmin):
    list_display = ('book', 'student', 'issue_date', 'due_date', 'status')
    list_filter = ('status', 'issue_date', 'due_date')
    search_fields = ('book__title', 'student__student_id', 'student__user__first_name')


@admin.register(BookReturn)
class BookReturnAdmin(admin.ModelAdmin):
    list_display = ('book_issue', 'return_date', 'condition', 'overdue_days', 'fine_amount')
    list_filter = ('condition', 'return_date')


@admin.register(Reservation)
class ReservationAdmin(admin.ModelAdmin):
    list_display = ('book', 'student', 'reservation_date', 'expiry_date', 'status')
    list_filter = ('status',)


@admin.register(Fine)
class FineAdmin(admin.ModelAdmin):
    list_display = ('student', 'book_issue', 'amount', 'paid_amount', 'status', 'issued_date')
    list_filter = ('status',)


@admin.register(Transaction)
class TransactionAdmin(admin.ModelAdmin):
    list_display = ('reference_code', 'transaction_type', 'student', 'book', 'amount', 'timestamp')
    list_filter = ('transaction_type',)
    search_fields = ('reference_code', 'description')
