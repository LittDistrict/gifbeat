'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { FFmpeg } from '@ffmpeg/ffmpeg'
import { fetchFile, toBlobURL } from '@ffmpeg/util'

type Props = {
	file: File | null
	onExport: (trimmed: File) => void
}

export default function TrimTool({ file, onExport }: Props) {
	const videoRef = useRef<HTMLVideoElement | null>(null)
	const [duration, setDuration] = useState<number>(0)
	const [start, setStart] = useState(0)
	const [end, setEnd] = useState(0)
	const [loading, setLoading] = useState(false)
	const ffmpegRef = useRef<FFmpeg | null>(null)

	useEffect(() => {
		if (!file) return
		setStart(0)
		setEnd(0)
	}, [file])

	const ensureFFmpeg = useMemo(() => async () => {
		if (ffmpegRef.current) return ffmpegRef.current
		const ffmpeg = new FFmpeg()
		const baseURL = 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/'
		await ffmpeg.load({
			coreURL: await toBlobURL(baseURL + 'ffmpeg-core.js', 'text/javascript'),
			wasmURL: await toBlobURL(baseURL + 'ffmpeg-core.wasm', 'application/wasm'),
		})
		ffmpegRef.current = ffmpeg
		return ffmpeg
	}, [])

	const handleLoadedMetadata = () => {
		const d = videoRef.current?.duration ?? 0
		setDuration(d)
		setEnd(d)
	}

	const exportClip = async () => {
		if (!file) return
		setLoading(true)
		try {
			const ffmpeg = await ensureFFmpeg()
			await ffmpeg.writeFile('input.mp4', await fetchFile(file))
			const ss = Math.max(0, Math.min(start, end)).toFixed(2)
			const t = (Math.max(0, end - start)).toFixed(2)
			await ffmpeg.exec(['-ss', ss, '-i', 'input.mp4', '-t', t, '-c', 'copy', 'out.mp4'])
			const data = await ffmpeg.readFile('out.mp4')
			const blob = new Blob([data], { type: 'video/mp4' })
			const trimmedFile = new File([blob], `trim-${Date.now()}.mp4`, { type: 'video/mp4' })
			onExport(trimmedFile)
		} finally {
			setLoading(false)
		}
	}

	return (
		<div className="space-y-3">
			<video
				ref={videoRef}
				controls
				src={file ? URL.createObjectURL(file) : undefined}
				onLoadedMetadata={handleLoadedMetadata}
				className="w-full rounded border border-white/10"
			/>
			<div className="flex items-center gap-3">
				<label className="text-sm">Start</label>
				<input type="range" min={0} max={duration} step={0.01} value={start} onChange={(e) => setStart(parseFloat(e.target.value))} className="w-full" />
				<label className="text-sm">End</label>
				<input type="range" min={0} max={duration} step={0.01} value={end} onChange={(e) => setEnd(parseFloat(e.target.value))} className="w-full" />
			</div>
			<div className="flex justify-end">
				<button onClick={exportClip} disabled={!file || loading} className="px-4 py-2 rounded bg-white text-black disabled:opacity-50">{loading ? 'Exporting...' : 'Export clip'}</button>
			</div>
		</div>
	)
}


