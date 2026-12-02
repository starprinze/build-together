CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
     AND (_user_id = auth.uid() OR coalesce(auth.role(), '') NOT IN ('anon', 'authenticated'));
$$;

CREATE OR REPLACE FUNCTION public.allocate_prediction_points()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NEW.status IN ('completed','walkover') AND (
       NEW.result IS NULL
       OR NEW.score_a IS DISTINCT FROM OLD.score_a
       OR NEW.score_b IS DISTINCT FROM OLD.score_b
       OR NEW.winner_id IS DISTINCT FROM OLD.winner_id) THEN
    IF NEW.winner_id IS NOT NULL AND NEW.winner_id = NEW.team_a_id THEN
      NEW.result := 'team_a';
    ELSIF NEW.winner_id IS NOT NULL AND NEW.winner_id = NEW.team_b_id THEN
      NEW.result := 'team_b';
    ELSIF NEW.score_a IS NOT NULL AND NEW.score_b IS NOT NULL THEN
      IF NEW.score_a > NEW.score_b THEN NEW.result := 'team_a';
      ELSIF NEW.score_b > NEW.score_a THEN NEW.result := 'team_b';
      ELSE NEW.result := 'draw';
      END IF;
    END IF;
  END IF;
  IF NEW.status NOT IN ('completed','walkover') AND OLD.status IN ('completed','walkover') THEN
    NEW.result := NULL;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.award_prediction_points()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF OLD.result IS DISTINCT FROM NEW.result THEN
    DELETE FROM public.points WHERE match_id = NEW.id AND reason = 'correct_prediction';
    IF NEW.result IS NOT NULL THEN
      INSERT INTO public.points (user_id, match_id, points, reason)
      SELECT p.user_id, NEW.id, 10, 'correct_prediction'
      FROM public.predictions p
      WHERE p.match_id = NEW.id AND p.prediction = NEW.result
      ON CONFLICT (user_id, match_id, reason) DO NOTHING;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;