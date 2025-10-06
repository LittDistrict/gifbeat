import { getSupabase } from './supabase/client'

export const BUCKET = 'user_uploads'

export async function uploadFileClient(userId: string, file: File) {
	const supabase = getSupabase()
	if (!supabase) throw new Error('Supabase not configured')
	const path = `${userId}/${Date.now()}-${file.name}`
	const { error } = await supabase.storage.from(BUCKET).upload(path, file, { upsert: true })
	if (error) {
		console.error('Upload error:', error)
		throw error
	}
	const { data } = supabase.storage.from(BUCKET).getPublicUrl(path)
	console.log('Public URL data:', data)
	return { path, url: data.publicUrl }
}


