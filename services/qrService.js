// export const buildProvisioningPayload = (imei, customerId = '', serverUrl = '') => {
//   return {
//     "android.app.extra.PROVISIONING_DEVICE_ADMIN_COMPONENT_NAME":
//       "com.balaji.app/.DeviceAdminReceiver",
//     "android.app.extra.PROVISIONING_DEVICE_ADMIN_PACKAGE_DOWNLOAD_LOCATION":
//       process.env.APK_DOWNLOAD_URL ||
//       "https://github.com/vishal-518/balaji-apk-releases/releases/download/v1.1.0/app-release.apk",
//     "android.app.extra.PROVISIONING_DEVICE_ADMIN_SIGNATURE_CHECKSUM":
//       process.env.APK_CHECKSUM ||
//       "aZnF6jNGxjrE5x_o6OgQuum7xrrgy-Fpv-O52Gl4xZc",
//     "android.app.extra.PROVISIONING_MODE": 1,
//     "android.app.extra.PROVISIONING_SKIP_ENCRYPTION": true,
//     "android.app.extra.PROVISIONING_LEAVE_ALL_SYSTEM_APPS_ENABLED": true,
//     "android.app.extra.PROVISIONING_ADMIN_EXTRAS_BUNDLE": {
//       customerId,
//       imei1: imei,
//       serverUrl,
//       shopName: "Balaji Communication",
//       supportPhone: "9636690689",
//     },
//   };
// };

export const buildProvisioningPayload = (imei,customerId = '',serverUrl = '',dealer = {} ) => {
  const shopName = String(dealer?.shopName || '').trim() || 'Balaji Communication';
  const supportPhone = String(dealer?.phone || '').trim() || '9636690689';
  const upiId = String(dealer?.upiId || '').trim();
  const upiQrImage = String(dealer?.upiQrImage || '').trim();
  const dealerName = String(dealer?.name || '').trim();

  const adminExtras = {
    customerId,
    imei1: imei,
    serverUrl,
    shopName,
    dealerName,
    supportPhone,
    dealerPhone: supportPhone,
  };

  // Note: Android QR provisioning extras bundle size limit hoti hai;
  // chhota base64/url ho to saath bhejein, warna lock/sync API se bhi fetch hota hai.
  if (upiId) {
    adminExtras.upiId = upiId;
  }
  if (upiQrImage && upiQrImage.length <= 4000) {
    adminExtras.upiQrImage = upiQrImage;
  }

  return {
    'android.app.extra.PROVISIONING_DEVICE_ADMIN_COMPONENT_NAME':
      'com.balaji.app/.DeviceAdminReceiver',
    'android.app.extra.PROVISIONING_DEVICE_ADMIN_PACKAGE_DOWNLOAD_LOCATION':
      process.env.APK_DOWNLOAD_URL ||
      'https://github.com/vishal-518/balaji-apk-releases/releases/download/v1.2.1/app-release.apk',
    'android.app.extra.PROVISIONING_DEVICE_ADMIN_SIGNATURE_CHECKSUM':
      process.env.APK_CHECKSUM ||
      'aZnF6jNGxjrE5x_o6OgQuum7xrrgy-Fpv-O52Gl4xZc',
    'android.app.extra.PROVISIONING_MODE': 1,
    'android.app.extra.PROVISIONING_SKIP_ENCRYPTION': true,
    'android.app.extra.PROVISIONING_LEAVE_ALL_SYSTEM_APPS_ENABLED': true,
    'android.app.extra.PROVISIONING_ADMIN_EXTRAS_BUNDLE': adminExtras,
  };
};