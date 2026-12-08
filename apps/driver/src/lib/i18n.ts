import { getLocales } from 'expo-localization';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

// Vietnamese and English for the SPVB pilot; Bahasa Indonesia and Hindi come later.
const resources = {
  en: {
    translation: {
      'login.title': 'Sign in',
      'login.phone': 'Phone number',
      'login.sendCode': 'Send code',
      'login.code': '6-digit code',
      'login.verify': 'Verify',
      'login.chooseTenant': 'Choose a company',
      'login.devCode': 'Dev code: {{code}}',
      'trips.title': "Today's trips",
      'trips.empty': 'No trips for today.',
      'trips.stops': '{{count}} stops',
      'trip.title': 'Trip {{code}}',
      'common.signOut': 'Sign out',
      'common.error': 'Something went wrong: {{message}}',
      'status.pending': 'Pending',
      'status.en_route': 'En route',
      'status.arrived': 'Arrived',
      'status.delivered': 'Delivered',
      'status.failed': 'Failed',
      'status.skipped': 'Skipped',
      'status.planned': 'Planned',
      'status.in_progress': 'In progress',
      'status.completed': 'Completed',
      'status.cancelled': 'Cancelled',
    },
  },
  vi: {
    translation: {
      'login.title': 'Đăng nhập',
      'login.phone': 'Số điện thoại',
      'login.sendCode': 'Gửi mã',
      'login.code': 'Mã 6 chữ số',
      'login.verify': 'Xác nhận',
      'login.chooseTenant': 'Chọn công ty',
      'login.devCode': 'Mã thử nghiệm: {{code}}',
      'trips.title': 'Chuyến hôm nay',
      'trips.empty': 'Hôm nay không có chuyến nào.',
      'trips.stops': '{{count}} điểm giao',
      'trip.title': 'Chuyến {{code}}',
      'common.signOut': 'Đăng xuất',
      'common.error': 'Đã xảy ra lỗi: {{message}}',
      'status.pending': 'Chờ',
      'status.en_route': 'Đang đến',
      'status.arrived': 'Đã đến',
      'status.delivered': 'Đã giao',
      'status.failed': 'Thất bại',
      'status.skipped': 'Bỏ qua',
      'status.planned': 'Đã lên kế hoạch',
      'status.in_progress': 'Đang chạy',
      'status.completed': 'Hoàn thành',
      'status.cancelled': 'Đã huỷ',
    },
  },
};

i18n.use(initReactI18next).init({
  resources,
  lng: getLocales()[0]?.languageCode === 'vi' ? 'vi' : 'en',
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
});

export default i18n;
