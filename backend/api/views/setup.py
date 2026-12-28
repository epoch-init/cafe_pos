import socket
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework_simplejwt.tokens import RefreshToken
from django.contrib.auth import get_user_model
from django.db import transaction
from api.models import Setting
from api.permissions import IsStrictSuperAdminUser

User = get_user_model()

def get_server_lan_ip():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(('10.255.255.255', 1))
        ip = s.getsockname()[0]
    except Exception:
        ip = '127.0.0.1'
    finally:
        s.close()
    return ip

class SetupStatusView(APIView):
    authentication_classes = []
    permission_classes = []

    def get(self, request):
        setting, _ = Setting.objects.get_or_create(id=1)
        has_superuser = User.objects.filter(is_superuser=True).exists()
        is_ready = bool(setting.is_setup_completed and has_superuser)

        bg_url = None
        if setting.login_background:
            bg_url = request.build_absolute_uri(setting.login_background.url) if request else setting.login_background.url

        host = request.get_host()
        scheme = request.scheme
        host_name = host.split(':')[0]
        if host_name in ('localhost', '127.0.0.1', '0.0.0.0'):
            lan_ip = get_server_lan_ip()
            port = request.get_port()
            server_url = f"{scheme}://{lan_ip}:{port}" if port and port not in ('80', '443') else f"{scheme}://{lan_ip}"
        else:
            server_url = f"{scheme}://{host}"

        scale = getattr(setting, 'font_scale', 100)
        return Response({
            'is_setup_completed': is_ready,
            'venue_name': setting.venue_name,
            'footer_text': setting.footer_text,
            'login_background': bg_url,
            'server_url': server_url,
            'printer_target': setting.printer_target,
            'auto_print_receipt': setting.auto_print_receipt,
            'auto_settle_orders': setting.auto_settle_orders,
            'print_price_on_kot': setting.print_price_on_kot,
            'font_scale': scale,
            'receipt_font_scale': scale,
            'manual_table_assignment': getattr(setting, 'manual_table_assignment', False),
        })

class SetupInitializeView(APIView):
    authentication_classes = []
    permission_classes = []

    @transaction.atomic
    def post(self, request):
        setting, _ = Setting.objects.get_or_create(id=1)
        has_superuser = User.objects.filter(is_superuser=True).exists()

        if setting.is_setup_completed and has_superuser:
            return Response(
                {'error': 'System has already completed initial onboarding in the database.'}, 
                status=status.HTTP_400_BAD_REQUEST
            )

        venue_name = request.data.get('venue_name', '').strip()
        footer_text = request.data.get('footer_text', '').strip()
        username = request.data.get('username', '').strip()
        password = request.data.get('password', '').strip()

        if not venue_name or not username or not password:
            return Response(
                {'error': 'Venue name, username, and password are required.'}, 
                status=status.HTTP_400_BAD_REQUEST
            )

        if len(password) < 6:
            return Response(
                {'error': 'Super-admin password must be at least 6 characters.'}, 
                status=status.HTTP_400_BAD_REQUEST
            )

        if User.objects.filter(username=username).exists():
            return Response(
                {'error': 'A user with that username already exists.'}, 
                status=status.HTTP_400_BAD_REQUEST
            )

        setting.venue_name = venue_name
        if footer_text:
            setting.footer_text = footer_text
        if 'login_background' in request.FILES:
            setting.login_background = request.FILES['login_background']
        
        auto_settle = request.data.get('auto_settle_orders')
        if auto_settle is not None:
            setting.auto_settle_orders = bool(str(auto_settle).lower() in ('true', '1', 'yes'))

        print_kot_price = request.data.get('print_price_on_kot')
        if print_kot_price is not None:
            setting.print_price_on_kot = bool(str(print_kot_price).lower() in ('true', '1', 'yes'))

        setting.is_setup_completed = True
        setting.save()

        user = User(
            username=username,
            role='superadmin',
            is_staff=True,
            is_superuser=True,
            is_active_user=True,
            is_active=True
        )
        user.set_password(password)
        user.save()

        refresh = RefreshToken.for_user(user)
        refresh['username'] = user.username
        refresh['role'] = 'superadmin'
        refresh['is_superuser'] = True

        bg_url = None
        if setting.login_background:
            bg_url = request.build_absolute_uri(setting.login_background.url) if request else setting.login_background.url

        return Response({
            'status': 'success',
            'is_setup_completed': setting.is_setup_completed,
            'venue_name': setting.venue_name,
            'footer_text': setting.footer_text,
            'login_background': bg_url,
            'printer_target': setting.printer_target,
            'auto_print_receipt': setting.auto_print_receipt,
            'auto_settle_orders': setting.auto_settle_orders,
            'print_price_on_kot': setting.print_price_on_kot,
            'font_scale': setting.font_scale,
            'receipt_font_scale': setting.font_scale,
            'manual_table_assignment': setting.manual_table_assignment,
            'access': str(refresh.access_token),
            'refresh': str(refresh),
            'user': {
                'id': user.id,
                'username': user.username,
                'role': 'superadmin',
                'is_superuser': True
            }
        })

class VenueSettingView(APIView):
    permission_classes = [IsStrictSuperAdminUser]

    def get(self, request):
        setting, _ = Setting.objects.get_or_create(id=1)
        has_superuser = User.objects.filter(is_superuser=True).exists()
        is_ready = bool(setting.is_setup_completed and has_superuser)

        bg_url = None
        if setting.login_background:
            bg_url = request.build_absolute_uri(setting.login_background.url) if request else setting.login_background.url

        scale = getattr(setting, 'font_scale', 100)
        return Response({
            'is_setup_completed': is_ready,
            'venue_name': setting.venue_name,
            'footer_text': setting.footer_text,
            'login_background': bg_url,
            'printer_target': setting.printer_target,
            'auto_print_receipt': setting.auto_print_receipt,
            'auto_settle_orders': setting.auto_settle_orders,
            'print_price_on_kot': setting.print_price_on_kot,
            'font_scale': scale,
            'receipt_font_scale': scale,
            'manual_table_assignment': setting.manual_table_assignment,
        })

    @transaction.atomic
    def patch(self, request):
        setting, _ = Setting.objects.get_or_create(id=1)

        venue_name = request.data.get('venue_name')
        if venue_name is not None and str(venue_name).strip():
            setting.venue_name = str(venue_name).strip()

        footer_text = request.data.get('footer_text')
        if footer_text is not None:
            setting.footer_text = str(footer_text).strip()

        printer_target = request.data.get('printer_target')
        if printer_target is not None:
            setting.printer_target = str(printer_target).strip()

        auto_print = request.data.get('auto_print_receipt')
        if auto_print is not None:
            setting.auto_print_receipt = bool(str(auto_print).lower() in ('true', '1', 'yes'))

        auto_settle = request.data.get('auto_settle_orders')
        if auto_settle is not None:
            setting.auto_settle_orders = bool(str(auto_settle).lower() in ('true', '1', 'yes'))

        print_kot_price = request.data.get('print_price_on_kot')
        if print_kot_price is not None:
            setting.print_price_on_kot = bool(str(print_kot_price).lower() in ('true', '1', 'yes'))

        manual_assign = request.data.get('manual_table_assignment')
        if manual_assign is not None:
            setting.manual_table_assignment = bool(str(manual_assign).lower() in ('true', '1', 'yes'))

        scale_input = request.data.get('receipt_font_scale') or request.data.get('font_scale')
        if scale_input is not None:
            try:
                scale_val = int(scale_input)
                scale_val = max(70, min(150, round(scale_val / 10) * 10))
                setting.font_scale = scale_val
            except (ValueError, TypeError):
                pass

        if 'login_background' in request.FILES:
            setting.login_background = request.FILES['login_background']
        elif 'login_background' in request.data and request.data['login_background'] in ('', 'null', None):
            setting.login_background = None

        setting.save()

        has_superuser = User.objects.filter(is_superuser=True).exists()
        is_ready = bool(setting.is_setup_completed and has_superuser)

        bg_url = None
        if setting.login_background:
            bg_url = request.build_absolute_uri(setting.login_background.url) if request else setting.login_background.url

        scale = setting.font_scale
        return Response({
            'status': 'success',
            'is_setup_completed': is_ready,
            'venue_name': setting.venue_name,
            'footer_text': setting.footer_text,
            'login_background': bg_url,
            'printer_target': setting.printer_target,
            'auto_print_receipt': setting.auto_print_receipt,
            'auto_settle_orders': setting.auto_settle_orders,
            'print_price_on_kot': setting.print_price_on_kot,
            'font_scale': scale,
            'receipt_font_scale': scale,
            'manual_table_assignment': setting.manual_table_assignment,
        })
