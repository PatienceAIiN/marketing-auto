import { HttpInterceptorFn, HttpRequest, HttpHandlerFn, HttpEvent } from '@angular/common/http';
import { inject } from '@angular/core';
import { Observable, throwError, catchError } from 'rxjs';
import { ToastService } from '../services/toast.service';

export const errorInterceptor: HttpInterceptorFn = (
  req: HttpRequest<unknown>,
  next: HttpHandlerFn
): Observable<HttpEvent<unknown>> => {
  const toastService = inject(ToastService);

  return next(req).pipe(
    catchError(err => {
      // Don't show toast for 401 (handled by auth interceptor) or specific skip cases
      if (err.status !== 401 && err.status !== 0) {
        const message = err.error?.message || err.message || 'An unexpected error occurred';

        if (err.status >= 500) {
          toastService.error('Server Error', message);
        } else if (err.status === 403) {
          toastService.error('Access Denied', message);
        } else if (err.status === 404) {
          // Don't show toast for 404
        } else if (err.status >= 400) {
          toastService.warning('Request Error', message);
        }
      }

      return throwError(() => err);
    })
  );
};
