DROP POLICY IF EXISTS "Organizations are viewable by everyone" ON public.organizations;
CREATE POLICY "Members owners and super admins can view organizations"
ON public.organizations FOR SELECT TO authenticated
USING (
  owner_id = auth.uid()
  OR public.is_org_member(id)
  OR public.is_super_admin(auth.uid())
);

DROP POLICY IF EXISTS "App config is readable by everyone" ON public.app_config;
CREATE POLICY "Public media upload settings are readable"
ON public.app_config FOR SELECT TO anon, authenticated
USING (key IN ('cloudinary_cloud_name', 'cloudinary_upload_preset'));