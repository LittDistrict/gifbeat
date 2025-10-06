'use client'

import { useCallback, useState } from 'react'
import { useDropzone } from 'react-dropzone'
import { uploadFileClient } from '@/lib/storage.client'
import { getSupabase } from '@/lib/supabase/client'
import { useUser } from '@/hooks/useUser'

export default function Uploader() {
	const { user } = useUser()
	const [status, setStatus] = useState<string | null>(null)
	const supabase = getSupabase()
	const onDrop = useCallback(
		async (acceptedFiles: File[]) => {
			if (!user) {
				setStatus('Please sign in to upload')
				return
			}
			for (const file of acceptedFiles) {
				try {
					setStatus('Uploading...')
					const { url } = await uploadFileClient(user.id, file)
					if (supabase) {
						await supabase.from('assets').insert({ user_id: user.id, filename: file.name, type: file.type.startsWith('image') ? 'gif' : 'video', url, duration: null })
					}
					setStatus('Uploaded!')
				} catch (e: any) {
					setStatus(e.message || 'Upload failed')
				}
			}
		}
	, [user])

	const { getRootProps, getInputProps, isDragActive } = useDropzone({ onDrop, accept: { 'image/gif': ['.gif'], 'video/mp4': ['.mp4'] } })

	return (
		<div {...getRootProps()} className="border border-dashed border-white/20 rounded h-[320px] flex items-center justify-center cursor-pointer">
			<input {...getInputProps()} />
			{isDragActive ? (
				<p>Drop the files here ...</p>
			) : (
				<p className="text-gray-300">Drag & drop videos or GIFs, or click to select</p>
			)}
			{status && <div className="absolute bottom-3 text-sm text-gray-200">{status}</div>}
		</div>
	)
}


