// حالة الاتصال بالإنترنت، متاحة في كل الشاشات (قبل الدخول وبعده)
import { useNetworkState } from 'expo-network';

/** true إن كان الجهاز متصلاً. أثناء الفحص الأول (undefined) نعتبره متصلاً حتى لا يظهر الشريط لحظة */
export function useOnline(): boolean {
  const net = useNetworkState();
  return net.isConnected !== false && net.isInternetReachable !== false;
}
