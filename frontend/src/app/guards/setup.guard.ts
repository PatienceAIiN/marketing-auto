import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { map, catchError, of } from 'rxjs';
import { environment } from '../../environments/environment';

export const setupGuard: CanActivateFn = () => {
  const http = inject(HttpClient);
  const router = inject(Router);
  const apiUrl = environment.apiUrl || '/api';

  return http.get<{ success: boolean; data: { initialized: boolean } }>(`${apiUrl}/setup/status`).pipe(
    map(response => {
      if (!response.data?.initialized) {
        router.navigate(['/setup']);
        return false;
      }
      return true;
    }),
    catchError(() => {
      // If can't reach server, allow login page
      return of(true);
    })
  );
};
