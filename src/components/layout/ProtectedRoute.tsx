import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { canAccessRoute } from '../../auth/permissions';
import type { Role } from '../../types/models';
import { LoadingState, NoAccessState } from '../common/StatusStates';

export function ProtectedRoute({
  allowedRoles,
  children,
}: {
  allowedRoles: readonly Role[];
  children: React.ReactNode;
}) {
  const { user, authLoading } = useAuth();

  if (authLoading) {
    return <LoadingState message="Verifying your session..." />;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (!canAccessRoute(user, allowedRoles)) {
    return (
      <NoAccessState
        message={`Signed in as ${user.name} (${user.role.replace('_', ' ')}). This route requires different permissions.`}
      />
    );
  }

  return <>{children}</>;
}
