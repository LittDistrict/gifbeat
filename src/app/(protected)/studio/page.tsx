import { createSupabaseServerClient } from '@/lib/supabase/server'
import StudioShell from './studioShell'

export const dynamic = 'force-dynamic'

export default async function StudioPage() {
	const supabase = createSupabaseServerClient()
	const {
		data: { user },
	} = await supabase.auth.getUser()

	return <StudioShell userId={user?.id ?? null} />
}


