'use client';

/** Who is signed in (ME-01), and the changes a person makes to their own session. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Route } from 'next';
import { authApi, type Me, type RoleContext } from './auth-api';
import { ME_QUERY, useSession } from './session';

export const ROLE = {
  superAdmin: 1,
  societyOwner: 2,
  institutionAdmin: 3,
  teacherStaff: 4,
  studentParent: 5,
} as const;

/** Where a school user lands and where "not your page" sends them. */
export const SCHOOL_HOME: Route = '/school/profile';

/** The page a signed-in person starts on. Pure, so it is tested on its own. */
export function destinationFor(me: Me): Route {
  if (me.userType === ROLE.superAdmin) return '/dashboard';
  return me.session.activeContext ? SCHOOL_HOME : '/school/choose-role';
}

export function useMe() {
  const { state } = useSession();
  return useQuery({
    queryKey: ME_QUERY,
    queryFn: () => authApi.me(),
    enabled: state.status === 'signed-in',
  });
}

/** AUTH-06: acts as another of the person's roles, then runs `onSwitched`. */
export function useSwitchRole(onSwitched: () => void) {
  const { roleChanged, readAgainElsewhere } = useSession();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (context: RoleContext) => authApi.switchRole(context),
    onSuccess: ({ accessToken, userType, activeContext }) => {
      roleChanged(accessToken);
      queryClient.setQueryData<Me>(ME_QUERY, (me) =>
        me ? { ...me, userType, session: { ...me.session, activeContext } } : me,
      );
      onSwitched();
    },
    // The server may have switched though no answer arrived, and a refused role means the list has changed.
    onError: () => {
      void queryClient.invalidateQueries();
      readAgainElsewhere();
    },
  });
}

/** ME-02: saves the language to the account. */
export function useChangeLanguage() {
  const queryClient = useQueryClient();
  const { readAgainElsewhere } = useSession();
  return useMutation({
    mutationFn: (language: string) => authApi.changeLanguage(language),
    onSuccess: async (me) => {
      // A read begun before the save would answer with the old language.
      await queryClient.cancelQueries({ queryKey: ME_QUERY });
      queryClient.setQueryData(ME_QUERY, me);
      readAgainElsewhere();
    },
  });
}
