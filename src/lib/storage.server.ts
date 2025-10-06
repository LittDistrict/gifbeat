import 'server-only'
import { createSupabaseServerClient } from './supabase/server'

export const BUCKET = 'user_uploads'

export async function uploadFileServer(userId: string, file: File) {
	const supabase = createSupabaseServerClient()
	const path = `${userId}/${Date.now()}-${file.name}`
	const { error } = await supabase.storage.from(BUCKET).upload(path, file, { upsert: true })
	if (error) throw error
	const { data } = supabase.storage.from(BUCKET).getPublicUrl(path)
	return { path, url: data.publicUrl }
}


