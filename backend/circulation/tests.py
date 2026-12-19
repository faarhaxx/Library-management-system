from datetime import timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from accounts.models import Librarian, Student
from catalog.models import Author, Book, Category
from circulation.models import BookIssue, Fine, Reservation, Transaction

User = get_user_model()


class LibraryManagementAPITests(APITestCase):
    def setUp(self):
        self.admin = User.objects.create_user(
            username='admin_test',
            email='admin_test@library.edu',
            password='Password@123',
            first_name='Admin',
            last_name='User',
            role=User.Role.ADMIN,
        )
        self.librarian_user = User.objects.create_user(
            username='lib_test',
            email='lib_test@library.edu',
            password='Password@123',
            first_name='Lib',
            last_name='Staff',
            role=User.Role.LIBRARIAN,
        )
        self.librarian = Librarian.objects.create(user=self.librarian_user, employee_id='LIB-T1')

        self.student_user = User.objects.create_user(
            username='stu_test',
            email='stu_test@student.edu',
            password='Password@123',
            first_name='Stu',
            last_name='Dent',
            role=User.Role.STUDENT,
        )
        self.student = Student.objects.create(user=self.student_user, student_id='STU-T1')

        self.category = Category.objects.create(name='Science')
        self.author = Author.objects.create(name='Carl Sagan')
        self.book = Book.objects.create(
            title='Cosmos',
            isbn='978-0345539434',
            author=self.author,
            category=self.category,
            total_copies=2,
            available_copies=2,
        )

    def test_student_registration_and_login(self):
        res = self.client.post(
            '/api/accounts/auth/register/',
            {
                'username': 'newstudent',
                'email': 'newstudent@edu.org',
                'password': 'StrongPassword@99',
                'confirm_password': 'StrongPassword@99',
                'first_name': 'New',
                'last_name': 'Learner',
                'department': 'Physics',
                'year_of_study': 2,
            },
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertIn('access', res.data)
        self.assertEqual(res.data['user']['role'], 'STUDENT')

        login_res = self.client.post(
            '/api/accounts/auth/login/',
            {'username': 'newstudent@edu.org', 'password': 'StrongPassword@99'},
            format='json',
        )
        self.assertEqual(login_res.status_code, status.HTTP_200_OK)
        self.assertIn('access', login_res.data)

    def test_rbac_enforcement(self):
        # Student cannot create books or view all students or manage librarians
        self.client.force_authenticate(user=self.student_user)
        self.assertEqual(
            self.client.post(
                '/api/catalog/books/',
                {
                    'title': 'Forbidden Book',
                    'isbn': '111-1111111111',
                    'author': self.author.id,
                    'category': self.category.id,
                    'total_copies': 1,
                },
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(self.client.get('/api/accounts/students/').status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.client.get('/api/accounts/librarians/').status_code, status.HTTP_403_FORBIDDEN)

        # Librarian can create books, cannot manage librarians or delete books
        self.client.force_authenticate(user=self.librarian_user)
        self.assertEqual(self.client.get('/api/accounts/librarians/').status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.client.delete(f'/api/catalog/books/{self.book.id}/').status_code, status.HTTP_403_FORBIDDEN)

    def test_issue_return_overdue_fine_and_payment_flow(self):
        self.client.force_authenticate(user=self.librarian_user)
        today = timezone.localdate()

        # Issue book with past due date to simulate overdue return
        issue_res = self.client.post(
            '/api/circulation/issues/',
            {
                'book': self.book.id,
                'student': self.student.id,
                'issue_date': (today - timedelta(days=10)).isoformat(),
                'due_date': (today - timedelta(days=3)).isoformat(),
            },
            format='json',
        )
        self.assertEqual(issue_res.status_code, status.HTTP_201_CREATED)
        issue_id = issue_res.data['id']
        self.book.refresh_from_db()
        self.assertEqual(self.book.available_copies, 1)

        # Return book -> 3 days overdue * $2.00 = $6.00 fine
        return_res = self.client.post(
            f'/api/circulation/issues/{issue_id}/return_book/',
            {'return_date': today.isoformat(), 'condition': 'GOOD'},
            format='json',
        )
        self.assertEqual(return_res.status_code, status.HTTP_200_OK)
        self.assertEqual(return_res.data['status'], BookIssue.Status.RETURNED)
        self.book.refresh_from_db()
        self.assertEqual(self.book.available_copies, 2)

        fine = Fine.objects.get(book_issue_id=issue_id)
        self.assertEqual(fine.amount, Decimal('6.00'))
        self.assertEqual(fine.status, Fine.Status.UNPAID)

        # Pay fine
        pay_res = self.client.post(
            f'/api/circulation/fines/{fine.id}/pay/',
            {'amount': '6.00', 'notes': 'Cash'},
            format='json',
        )
        self.assertEqual(pay_res.status_code, status.HTTP_200_OK)
        self.assertEqual(pay_res.data['status'], Fine.Status.PAID)
        self.assertTrue(Transaction.objects.filter(transaction_type=Transaction.TransactionType.FINE_PAID).exists())

    def test_reservation_and_fulfill_flow(self):
        self.client.force_authenticate(user=self.student_user)
        res = self.client.post(
            '/api/circulation/reservations/',
            {'book': self.book.id, 'notes': 'Hold for Monday'},
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        res_id = res.data['id']

        self.client.force_authenticate(user=self.librarian_user)
        approve_res = self.client.post(f'/api/circulation/reservations/{res_id}/approve/')
        self.assertEqual(approve_res.status_code, status.HTTP_200_OK)
        self.assertEqual(approve_res.data['status'], Reservation.Status.APPROVED)

        fulfill_res = self.client.post(f'/api/circulation/reservations/{res_id}/fulfill/')
        self.assertEqual(fulfill_res.status_code, status.HTTP_200_OK)
        self.assertEqual(fulfill_res.data['reservation']['status'], Reservation.Status.FULFILLED)
        self.book.refresh_from_db()
        self.assertEqual(self.book.available_copies, 1)

    def test_dashboard_and_reports_endpoints(self):
        self.client.force_authenticate(user=self.admin)
        dash = self.client.get('/api/circulation/dashboard/')
        self.assertEqual(dash.status_code, status.HTTP_200_OK)
        self.assertIn('stats', dash.data)

        rep = self.client.get('/api/circulation/reports/?period=monthly')
        self.assertEqual(rep.status_code, status.HTTP_200_OK)
        self.assertIn('summary', rep.data)
