-- 계정 삭제가 실패하던 원인: site_announcements.updated_by 가 profiles(id) 를
-- ON DELETE 절 없이(=NO ACTION) 참조했다. 공지를 수정한 관리자가 탈퇴하려 하면
-- 이 행이 프로필을 붙잡아 profiles 삭제가 막히고 → auth.users 삭제(admin.deleteUser)까지
-- 통째로 실패했다. 공지의 '누가 마지막에 고쳤나'는 그 사람이 사라지면 비워도 된다 → SET NULL.
ALTER TABLE public.site_announcements DROP CONSTRAINT IF EXISTS site_announcements_updated_by_fkey;
ALTER TABLE public.site_announcements ADD CONSTRAINT site_announcements_updated_by_fkey
  FOREIGN KEY (updated_by) REFERENCES public.profiles(id) ON DELETE SET NULL;
