from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    BookIssueViewSet,
    BookReturnViewSet,
    DashboardView,
    FineViewSet,
    ReportsView,
    ReservationViewSet,
    TransactionViewSet,
)

router = DefaultRouter()
router.register(r'issues', BookIssueViewSet, basename='book-issue')
router.register(r'returns', BookReturnViewSet, basename='book-return')
router.register(r'reservations', ReservationViewSet, basename='reservation')
router.register(r'fines', FineViewSet, basename='fine')
router.register(r'transactions', TransactionViewSet, basename='transaction')

urlpatterns = [
    path('dashboard/', DashboardView.as_view(), name='dashboard-stats'),
    path('reports/', ReportsView.as_view(), name='reports'),
    path('', include(router.urls)),
]
