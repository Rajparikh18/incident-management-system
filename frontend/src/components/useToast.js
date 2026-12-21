import { use } from 'react';
import ToastContext from './ToastContext.js';

export const useToast = () => {
  const notify = use(ToastContext);
  if (!notify) throw new Error('useToast must be used inside ToastProvider.');
  return notify;
};