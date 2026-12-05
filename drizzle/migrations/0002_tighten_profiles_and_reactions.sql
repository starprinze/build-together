CREATE OR REPLACE FUNCTION public.profile_is_public(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT EXISTS (SELECT 1 FROM public.predictions p JOIN public.matches m ON m.id = p.match_id
    WHERE p.user_id = _user_id AND public.event_is_public(m.event_id));
$$;
GRANT EXECUTE ON FUNCTION public.profile_is_public(uuid) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.can_view_member_profile(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT public.is_super_admin(auth.uid()) OR EXISTS (SELECT 1 FROM public.organization_members om
    WHERE om.user_id = _user_id AND public.can_manage_org(om.organization_id));
$$;
REVOKE EXECUTE ON FUNCTION public.can_view_member_profile(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.can_view_member_profile(uuid) TO authenticated, service_role;

DROP POLICY IF EXISTS "Profiles viewable by everyone" ON public.profiles;
CREATE POLICY "Leaderboard profiles are public" ON public.profiles FOR SELECT TO anon, authenticated
  USING (public.profile_is_public(user_id));
CREATE POLICY "Own and managed profiles" ON public.profiles FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.can_view_member_profile(user_id));

DROP POLICY IF EXISTS "Reactions viewable by everyone" ON public.match_reactions;
CREATE POLICY "Reactions viewable on public events" ON public.match_reactions FOR SELECT TO anon, authenticated
  USING (EXISTS (SELECT 1 FROM public.matches m WHERE m.id = match_reactions.match_id
    AND (public.event_is_public(m.event_id) OR public.can_manage_event(m.event_id))));