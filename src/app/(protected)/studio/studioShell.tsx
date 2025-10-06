'use client'

import React, { useEffect, useRef, useState } from 'react'
import { getSupabase } from '@/lib/supabase/client'
import { uploadFileClient } from '@/lib/storage.client'
import { FFmpeg } from '@ffmpeg/ffmpeg'
import { fetchFile, toBlobURL } from '@ffmpeg/util'

type LibraryFile = { id: string; name: string; url: string | null; type: 'gif' | 'video' | null; selected: boolean; progress?: number; status?: 'empty' | 'uploading' | 'done' | 'error'; durationSec?: number }
type TimelineClip = { id: string; name: string; url: string; type: 'gif' | 'video'; duration: number; start: number; end: number }

export default function StudioShell({ userId }: { userId: string | null }) {
	const supabase = getSupabase()
	const [libraryFiles, setLibraryFiles] = useState<LibraryFile[]>(() => Array.from({ length: 3 }).map((_, i) => ({ id: `slot-${i+1}`, name: `Slot ${i+1}`, url: null, type: null, selected: false, status: 'empty', progress: 0 })))
	const libraryRef = useRef(libraryFiles)
	useEffect(() => { libraryRef.current = libraryFiles }, [libraryFiles])
	const [activeLibrary, setActiveLibrary] = useState<'personal' | 'gifbeat'>('personal')
	const [gifbeatLibrary, setGifbeatLibrary] = useState<LibraryFile[]>([])
	const [searchTerm, setSearchTerm] = useState('')
	const [timelineClips, setTimelineClips] = useState<TimelineClip[]>([])
	const [isPlaying, setIsPlaying] = useState(false)
	const [timelinePosition, setTimelinePosition] = useState(0)
	const [isExporting, setIsExporting] = useState(false)
	const [exportProgress, setExportProgress] = useState(0)
	const [showCancel, setShowCancel] = useState(false)
	const [isCancelled, setIsCancelled] = useState(false)
	const [selectedClip, setSelectedClip] = useState<TimelineClip | null>(null)
	const [selectedPosition, setSelectedPosition] = useState<number>(0)
	const [timelineClickPosition, setTimelineClickPosition] = useState<number | null>(null)
	const [draggedClipId, setDraggedClipId] = useState<string | null>(null)
	const [dragOverClipId, setDragOverClipId] = useState<string | null>(null)
	const inputRef = useRef<HTMLInputElement | null>(null)
	const previewVideoRef = useRef<HTMLVideoElement | null>(null)
	const timelineRef = useRef<HTMLDivElement | null>(null)
	const ffmpegRef = useRef<FFmpeg | null>(null)
	const exportTimeoutRef = useRef<NodeJS.Timeout | null>(null)

	// Open file chooser
	const openPicker = () => inputRef.current?.click()

	// Assign files to empty slots, upload to Supabase, update rows
    const onPickFiles: React.ChangeEventHandler<HTMLInputElement> = async (e) => {
		if (!userId || !e.target.files) return
		const files = Array.from(e.target.files)
        let nextIndex = libraryRef.current.findIndex((f) => f.status === 'empty')
		for (const file of files) {
            // Ensure there is a slot available and work on a local rows snapshot
            let rowsSnapshot = libraryRef.current
            if (nextIndex === -1) {
                const newIndex = rowsSnapshot.length
                const newRow: LibraryFile = { id: `slot-${newIndex+1}`, name: `Slot ${newIndex+1}`, url: null, type: null, selected: false, status: 'empty', progress: 0 }
                rowsSnapshot = [...rowsSnapshot, newRow]
                setLibraryFiles(rowsSnapshot)
                libraryRef.current = rowsSnapshot
                nextIndex = newIndex
            }
            const localUrl = URL.createObjectURL(file)
            const fileType: 'gif' | 'video' = file.type.startsWith('image') ? 'gif' : 'video'
            const rowId = rowsSnapshot[nextIndex]?.id
            if (!rowId) break
            setLibraryFiles((rows) => rows.map((r) => (r.id === rowId ? { ...r, name: file.name, url: localUrl, type: fileType, status: 'uploading', progress: 10 } : r)))
            // probe duration for videos
            if (fileType === 'video') {
                try {
                    const dur = await getVideoDuration(localUrl)
                    setLibraryFiles((rows) => rows.map((r) => (r.id === rowId ? { ...r, durationSec: dur } : r)))
                } catch {}
            }
			try {
				const { url } = await uploadFileClient(userId, file)
				if (supabase) {
					await supabase
						.from('assets')
						.insert({ user_id: userId, filename: file.name, type: fileType, url, duration: null })
				}
				setLibraryFiles((rows) => rows.map((r) => (r.id === rowId ? { ...r, url, status: 'done', progress: 100 } : r)))
			} catch {
				setLibraryFiles((rows) => rows.map((r) => (r.id === rowId ? { ...r, status: 'error' } : r)))
			}
            nextIndex = libraryRef.current.findIndex((f) => f.status === 'empty')
		}
		// clear the input for next selection
		e.target.value = ''
	}

	// Toggle a row checkbox
	const toggleRow = (id: string) => setLibraryFiles((rows) => rows.map((r) => (r.id === id ? { ...r, selected: !r.selected } : r)))

	// Attach selected rows into the timeline
	const useSelected = () => {
		const currentLibrary = activeLibrary === 'personal' ? libraryFiles : gifbeatLibrary
		const chosen = currentLibrary.filter((f) => f.selected && f.url && f.type)
		const DEFAULT_DURATION = 5
		setTimelineClips(
			chosen.map((f) => {
				const dur = f.type === 'video' && f.durationSec ? f.durationSec : DEFAULT_DURATION
				return {
					id: f.id,
					name: f.name,
					url: f.url as string,
					type: f.type as 'gif' | 'video',
					duration: dur,
					start: 0,
					end: dur,
				}
			})
		)
	}

	// Toggle selection for GifBeat library
	const toggleGifbeatSelection = (id: string) => {
		setGifbeatLibrary(prev => prev.map(item => 
			item.id === id ? { ...item, selected: !item.selected } : item
		))
	}

	// Filter GifBeat library based on search
	const filteredGifbeatLibrary = gifbeatLibrary.filter(item => 
		searchTerm === '' || item.name.toLowerCase().includes(searchTerm.toLowerCase())
	)

	// Play/pause functionality - plays entire timeline once
	const togglePlay = () => {
		if (isPlaying) {
			setIsPlaying(false)
			setTimelinePosition(0)
			// Don't clear selectedClip - keep showing current frame
		} else {
			setIsPlaying(true)
			playTimelineOnce()
		}
	}

	// Play entire timeline once from start to end
	const playTimelineOnce = () => {
		if (timelineClips.length === 0) {
			setIsPlaying(false)
			return
		}
		
		const totalDuration = timelineClips.reduce((total, clip) => total + (clip.end - clip.start), 0)
		const startTime = Date.now()
		
		const updatePlayback = () => {
			if (!isPlaying) return
			
			const elapsed = (Date.now() - startTime) / 1000
			const progress = Math.min(elapsed / totalDuration, 1)
			setTimelinePosition(progress)
			
			// Find current clip based on elapsed time
			let currentTime = 0
			let currentClip = null
			let clipProgress = 0
			
			for (const clip of timelineClips) {
				const clipDuration = clip.end - clip.start
				if (elapsed >= currentTime && elapsed < currentTime + clipDuration) {
					currentClip = clip
					clipProgress = (elapsed - currentTime) / clipDuration
					break
				}
				currentTime += clipDuration
			}
			
			if (currentClip) {
				setSelectedClip(currentClip)
				const frameTime = currentClip.start + (currentClip.end - currentClip.start) * clipProgress
				setSelectedPosition(frameTime)
				
				// Update video to show current frame
				if (previewVideoRef.current) {
					previewVideoRef.current.currentTime = frameTime
				}
			}
			
			if (progress < 1) {
				requestAnimationFrame(updatePlayback)
			} else {
				// End of timeline
				setIsPlaying(false)
				setTimelinePosition(0)
				// Keep showing the last frame instead of clearing
			}
		}
		
		// Start with first clip
		if (timelineClips.length > 0) {
			setSelectedClip(timelineClips[0])
			setSelectedPosition(timelineClips[0].start)
		}
		
		requestAnimationFrame(updatePlayback)
	}

	// Load GifBeat library from public/gifs
	useEffect(() => {
		const loadGifbeatLibrary = async () => {
			try {
				const response = await fetch('/api/default-assets')
				const data = await response.json()
				if (data.success && data.assets) {
					const gifbeatFiles = data.assets.map((asset: { name: string; url: string }, index: number) => ({
						id: `gifbeat-${index}`,
						name: asset.name,
						url: asset.url,
						type: 'gif' as const,
						selected: false,
						status: 'done' as const,
						progress: 100
					}))
					setGifbeatLibrary(gifbeatFiles)
				}
			} catch (error) {
				console.error('Failed to load GifBeat library:', error)
			}
		}
		
		loadGifbeatLibrary()
	}, [])

	// Initialize FFmpeg
	useEffect(() => {
		const loadFFmpeg = async () => {
			const ffmpeg = new FFmpeg()
			ffmpegRef.current = ffmpeg
			
			ffmpeg.on('progress', ({ progress }) => {
				setExportProgress(Math.round(progress * 100))
			})
			
			try {
				const baseURL = 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/umd'
				await ffmpeg.load({
					coreURL: await toBlobURL(`${baseURL}/ffmpeg-core.js`, 'text/javascript'),
					wasmURL: await toBlobURL(`${baseURL}/ffmpeg-core.wasm`, 'application/wasm'),
				})
			} catch {
				console.error('Failed to load FFmpeg')
			}
		}
		
		loadFFmpeg()
	}, [])

	// Cancel export functionality
	const cancelExport = () => {
		setIsCancelled(true)
		setIsExporting(false)
		setShowCancel(false)
		setExportProgress(0)
		if (exportTimeoutRef.current) {
			clearTimeout(exportTimeoutRef.current)
		}
		// Terminate FFmpeg if running
		if (ffmpegRef.current) {
			try {
				ffmpegRef.current.terminate()
			} catch (error) {
				console.log('FFmpeg termination handled')
			}
		}
	}

	// Delete clip at white line position
	const deleteClipAtPosition = () => {
		if (timelineClips.length === 0 || timelineClickPosition === null) return
		
		const timelineRect = timelineRef.current?.getBoundingClientRect()
		if (!timelineRect) return
		
		const totalWidth = timelineRect.width
		const clickPercentage = timelineClickPosition / totalWidth
		const totalDuration = timelineClips.reduce((total, clip) => total + (clip.end - clip.start), 0)
		const targetTime = clickPercentage * totalDuration
		
		// Find which clip contains this time
		let currentTime = 0
		let clipIndex = -1
		
		for (let i = 0; i < timelineClips.length; i++) {
			const clip = timelineClips[i]
			const clipDuration = clip.end - clip.start
			if (targetTime >= currentTime && targetTime < currentTime + clipDuration) {
				clipIndex = i
				break
			}
			currentTime += clipDuration
		}
		
		if (clipIndex >= 0) {
			// Remove the clip at this position
			setTimelineClips(prev => prev.filter((_, index) => index !== clipIndex))
			setTimelineClickPosition(null)
			setSelectedClip(null)
		}
	}

	// Drag and drop handlers for timeline reordering
	const handleDragStart = (clipId: string) => {
		setDraggedClipId(clipId)
	}

	const handleDragEnd = () => {
		if (draggedClipId && dragOverClipId && draggedClipId !== dragOverClipId) {
			// Reorder clips
			const draggedIndex = timelineClips.findIndex(c => c.id === draggedClipId)
			const targetIndex = timelineClips.findIndex(c => c.id === dragOverClipId)
			
			if (draggedIndex !== -1 && targetIndex !== -1) {
				const newClips = [...timelineClips]
				const draggedClip = newClips.splice(draggedIndex, 1)[0]
				newClips.splice(targetIndex, 0, draggedClip)
				setTimelineClips(newClips)
			}
		}
		setDraggedClipId(null)
		setDragOverClipId(null)
	}

	const handleDragOver = (clipId: string) => {
		setDragOverClipId(clipId)
	}

	// Export functionality with real FFmpeg
	const exportTimeline = async () => {
		if (timelineClips.length === 0) {
			alert('No clips in timeline to export')
			return
		}
		
		if (!ffmpegRef.current) {
			alert('FFmpeg not loaded yet. Please wait and try again.')
			return
		}
		
		setIsExporting(true)
		setExportProgress(0)
		setIsCancelled(false)
		setShowCancel(false)
		
		// Show cancel button after 1 second
		exportTimeoutRef.current = setTimeout(() => {
			if (isExporting && !isCancelled) {
				setShowCancel(true)
			}
		}, 1000)
		
		try {
			const ffmpeg = ffmpegRef.current
			
			// Download and prepare input files
			const inputFiles = []
			const filterComplex = []
			
			for (let i = 0; i < timelineClips.length; i++) {
				if (isCancelled) {
					throw new Error('Export cancelled by user')
				}
				
				const clip = timelineClips[i]
				const fileName = `input${i}.${clip.type === 'gif' ? 'gif' : 'mp4'}`
				
				// Download the file
				const fileData = await fetchFile(clip.url)
				await ffmpeg.writeFile(fileName, fileData)
				inputFiles.push(fileName)
				
				// Create filter for trimming
				const duration = clip.end - clip.start
				filterComplex.push(`[${i}:v]trim=start=${clip.start}:end=${clip.end},setpts=PTS-STARTPTS[v${i}]`)
				filterComplex.push(`[${i}:a]atrim=start=${clip.start}:end=${clip.end},asetpts=PTS-STARTPTS[a${i}]`)
			}
			
			if (isCancelled) {
				throw new Error('Export cancelled by user')
			}
			
			// Concatenate all clips
			const concatInputs = inputFiles.map((_, i) => `[v${i}][a${i}]`).join('')
			const concatFilter = `${concatInputs}concat=n=${timelineClips.length}:v=1:a=1[outv][outa]`
			
			// Run FFmpeg
			await ffmpeg.exec([
				'-i', inputFiles[0],
				...inputFiles.slice(1).flatMap(file => ['-i', file]),
				'-filter_complex', [...filterComplex, concatFilter].join(';'),
				'-map', '[outv]',
				'-map', '[outa]',
				'-c:v', 'libx264',
				'-c:a', 'aac',
				'output.mp4'
			])
			
			if (isCancelled) {
				throw new Error('Export cancelled by user')
			}
			
			// Get the output file
			const data = await ffmpeg.readFile('output.mp4')
			const blob = new Blob([data], { type: 'video/mp4' })
			const url = URL.createObjectURL(blob)
			
			// Download the file
			const a = document.createElement('a')
			a.href = url
			a.download = `gifbeat-export-${Date.now()}.mp4`
			document.body.appendChild(a)
			a.click()
			document.body.removeChild(a)
			URL.revokeObjectURL(url)
			
			// Clean up
			for (const file of inputFiles) {
				await ffmpeg.deleteFile(file)
			}
			await ffmpeg.deleteFile('output.mp4')
			
			if (!isCancelled) {
				alert('Export completed successfully!')
			}
			
		} catch (error) {
			if (!isCancelled) {
				console.error('Export failed:', error)
				alert('Export failed. Check console for details.')
			}
		} finally {
			setIsExporting(false)
			setExportProgress(0)
			setShowCancel(false)
			setIsCancelled(false)
			if (exportTimeoutRef.current) {
				clearTimeout(exportTimeoutRef.current)
			}
		}
	}

	return (
		<div className="min-h-screen grid grid-rows-[1fr_auto] gap-3 p-4 md:p-8 bg-black text-white">
			<div className="grid grid-cols-1 lg:grid-cols-[360px_1fr] gap-4 min-h-0">
				{/* Library Panel */}
				<section className="bg-white/5 rounded p-4 flex flex-col min-h-0">
					{/* Library Tabs */}
					<div className="flex gap-2 mb-4">
						<button 
							onClick={() => setActiveLibrary('personal')}
							className={`px-3 py-1 rounded text-sm font-medium transition-colors ${
								activeLibrary === 'personal' 
									? 'bg-[rgb(239,207,80)] text-black' 
									: 'bg-white/10 text-white hover:bg-white/20'
							}`}
						>
							My Library
						</button>
						<button 
							onClick={() => setActiveLibrary('gifbeat')}
							className={`px-3 py-1 rounded text-sm font-medium transition-colors ${
								activeLibrary === 'gifbeat' 
									? 'bg-[rgb(239,207,80)] text-black' 
									: 'bg-white/10 text-white hover:bg-white/20'
							}`}
						>
							GifBeat Library
						</button>
					</div>

					{/* Action Buttons */}
					<div className="flex items-center justify-between mb-3">
						{activeLibrary === 'personal' ? (
							<>
								<button onClick={openPicker} className="font-semibold text-[rgb(239,207,80)]">Add File — GifBeat</button>
								<input ref={inputRef} type="file" multiple className="hidden" onChange={onPickFiles} />
							</>
						) : (
							<div className="flex-1">
								<input 
									type="text" 
									placeholder="Search GIFs..." 
									value={searchTerm}
									onChange={(e) => setSearchTerm(e.target.value)}
									className="w-full px-3 py-1 rounded bg-black/40 border border-white/20 text-white placeholder:text-gray-400 text-sm"
								/>
							</div>
						)}
						<button onClick={useSelected} className="font-semibold text-[rgb(239,207,80)]">Use</button>
					</div>

					{/* Library Content */}
					<div className="flex-1 overflow-auto">
						{activeLibrary === 'personal' ? (
							<ul className="divide-y divide-white/10">
								{libraryFiles.map((row, i) => (
									<li key={row.id} className="flex items-center gap-3 py-2">
										<span className="w-6 text-gray-300 text-sm">{i+1}</span>
										<div className="flex-1 min-w-0 flex items-center gap-3">
											{row.url ? (
												row.type === 'gif' ? (
													<img src={row.url} alt="thumb" className="w-10 h-10 object-cover rounded" />
												) : (
													<video src={row.url} className="w-10 h-10 object-cover rounded" muted playsInline />
												)
											) : (
												<div className="w-10 h-10 rounded bg-white/5" />
											)}
											<div className="truncate">
												{row.status === 'empty' ? (
													<span className="text-gray-400">empty slot</span>
												) : (
													<span className="text-sm">{row.name}</span>
												)}
												{row.type === 'video' && row.durationSec != null && (
													<span className="block text-[10px] text-gray-400">{row.durationSec.toFixed(1)}s</span>
												)}
												{row.status === 'uploading' && (
													<div className="h-1 bg-white/10 rounded overflow-hidden mt-1">
														<div className="h-1 bg-[rgb(239,207,80)]" style={{ width: `${row.progress||0}%` }} />
													</div>
												)}
											</div>
										</div>
										<input type="checkbox" className="ml-auto" disabled={!row.url} checked={row.selected} onChange={() => toggleRow(row.id)} />
									</li>
								))}
							</ul>
						) : (
							<div className="grid grid-cols-2 gap-3">
								{filteredGifbeatLibrary.map((item) => (
									<div 
										key={item.id} 
										className={`relative aspect-square rounded-lg overflow-hidden cursor-pointer border-2 transition-all ${
											item.selected 
												? 'border-[rgb(239,207,80)] shadow-lg shadow-[rgb(239,207,80)]/50' 
												: 'border-transparent hover:border-gray-700'
										}`}
										onClick={() => toggleGifbeatSelection(item.id)}
									>
										<img
											src={item.url!}
											alt={item.name}
											className="w-full h-full object-cover"
										/>
										{item.selected && (
											<div className="absolute inset-0 bg-[rgb(239,207,80)]/20 flex items-center justify-center">
												<div className="w-8 h-8 rounded-full bg-[rgb(239,207,80)] flex items-center justify-center">
													<svg className="w-5 h-5 text-black" fill="currentColor" viewBox="0 0 20 20">
														<path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
													</svg>
												</div>
											</div>
										)}
									</div>
								))}
							</div>
						)}
					</div>
				</section>

				{/* Preview */}
				<section className="bg-white/5 rounded p-4 min-h-[360px] flex flex-col min-h-0">
					<div className="flex items-center justify-between mb-3">
						<h2 className="font-semibold">Preview</h2>
						<div className="flex gap-2">
							<button 
								onClick={exportTimeline} 
								disabled={isExporting}
								className="px-3 py-1 rounded bg-[rgb(239,207,80)] text-black text-sm disabled:opacity-50 disabled:cursor-not-allowed"
							>
								{isExporting ? `Exporting... ${exportProgress}%` : 'Export'}
							</button>
							{showCancel && (
								<button 
									onClick={cancelExport}
									className="px-3 py-1 rounded bg-red-600 text-white text-sm hover:bg-red-700"
								>
									Cancel
								</button>
							)}
						</div>
					</div>
					<div className="flex-1 grid place-items-center bg-black/40 rounded">
						{selectedClip ? (
							<VideoPreview 
								clip={selectedClip} 
								position={selectedPosition}
								ref={previewVideoRef}
							/>
						) : timelineClips.length > 0 ? (
							<VideoPreview 
								clip={timelineClips[0]} 
								position={timelineClips[0].start}
								ref={previewVideoRef}
							/>
						) : (
							<p className="text-gray-400">Add clips to timeline to preview</p>
						)}
					</div>
				</section>
			</div>

			{/* Timeline */}
			<section className="bg-white/5 rounded p-4 min-h-[160px]">
				<div className="flex items-center justify-between mb-2">
					<h2 className="font-semibold">Timeline</h2>
					<div className="flex gap-2">
						<button
							onClick={togglePlay}
							className="px-3 py-1 rounded bg-[rgb(239,207,80)] text-black text-sm hover:bg-[rgb(239,207,80)]/80 flex items-center gap-1"
						>
							{isPlaying ? '⏸' : '▶'}
						</button>
						{timelineClickPosition !== null && (
							<button
								onClick={deleteClipAtPosition}
								className="px-3 py-1 rounded bg-red-600 text-white text-sm hover:bg-red-700 flex items-center gap-1"
							>
								<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
									<path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M10 11v6M14 11v6"/>
								</svg>
							</button>
						)}
					</div>
				</div>
				{/* Timeline scrubber */}
				{timelineClips.length > 0 && (
					<div className="mb-2 relative">
						<div className="h-1 bg-gray-600 rounded-full">
							<div 
								className="h-full bg-[rgb(239,207,80)] rounded-full transition-all duration-100"
								style={{ width: `${timelinePosition * 100}%` }}
							/>
						</div>
						<div className="text-xs text-gray-400 mt-1">
							{Math.round(timelinePosition * 100)}% • {timelineClips.length} clips
						</div>
					</div>
				)}
				<div 
					className="flex gap-2 overflow-x-auto relative" 
					ref={timelineRef}
					onClick={(e) => {
						const rect = timelineRef.current?.getBoundingClientRect()
						if (!rect) return
						const x = e.clientX - rect.left
						const totalWidth = rect.width
						const percentage = x / totalWidth
						setTimelineClickPosition(x)
						
						// Find which clip this position corresponds to
						let currentTime = 0
						const totalDuration = timelineClips.reduce((total, clip) => total + (clip.end - clip.start), 0)
						const targetTime = percentage * totalDuration
						
						for (const clip of timelineClips) {
							const clipDuration = clip.end - clip.start
							if (targetTime >= currentTime && targetTime < currentTime + clipDuration) {
								const clipProgress = (targetTime - currentTime) / clipDuration
								const frameTime = clip.start + (clip.end - clip.start) * clipProgress
								setSelectedClip(clip)
								setSelectedPosition(frameTime)
								break
							}
							currentTime += clipDuration
						}
					}}
				>
					{timelineClips.map((clip, idx) => (
						<TimelineItem
							key={`${clip.id}-${idx}`}
							clip={clip}
							onHover={(c) => setHoverClip(c)}
							onLeave={() => setHoverClip(null)}
							onSelect={(c, position) => {
								setSelectedClip(c)
								setSelectedPosition(position)
							}}
							onDragStart={handleDragStart}
							onDragEnd={handleDragEnd}
							onDragOver={handleDragOver}
							onUpdate={(updated) => {
				// Validate the updated clip values
				const validated = {
					...updated,
					start: isNaN(updated.start) ? 0 : Math.max(0, updated.start),
					end: isNaN(updated.end) ? updated.duration : Math.min(updated.duration, Math.max(updated.start + 0.1, updated.end))
				}
				setTimelineClips((prev) => prev.map((c, i) => (i === idx ? validated : c)))
			}}
						/>
					))}
					{/* Global timeline position indicator */}
					{timelineClickPosition !== null && (
						<div 
							className="absolute w-1 bg-white pointer-events-none z-10"
							style={{ 
								left: timelineClickPosition,
								top: '-8px',
								bottom: '-8px'
							}}
						/>
					)}
				</div>
			</section>
		</div>
	)
}

function clamp(n: number, min: number, max: number) { return Math.max(min, Math.min(max, n)) }

function TimelineItem({ clip, onHover, onLeave, onUpdate, onDragStart, onDragEnd, onDragOver }: { 
	clip: TimelineClip; 
	onHover: (c: TimelineClip)=>void; 
	onLeave: ()=>void; 
	onUpdate: (c: TimelineClip)=>void; 
	onDragStart: (clipId: string) => void;
	onDragEnd: () => void;
	onDragOver: (clipId: string) => void;
}) {
	const containerRef = useRef<HTMLDivElement | null>(null)
	const videoRef = useRef<HTMLVideoElement | null>(null)
	const [isHover, setIsHover] = useState(false)
	const [indicatorX, setIndicatorX] = useState<number | null>(null)

	// Keep preview in sync while hovering and when clip updates
	useEffect(() => {
		if (isHover) onHover(clip)
	}, [isHover, clip, onHover])

	const startResize = (edge: 'start'|'end') => (e: React.MouseEvent) => {
		e.preventDefault()
		e.stopPropagation()
		const el = containerRef.current
		if (!el) return
		const width = el.offsetWidth || 1
		const initial = { start: clip.start, end: clip.end }
		const startX = e.clientX
		const onMove = (ev: MouseEvent) => {
			const dx = ev.clientX - startX
			const duration = clip.duration || 5 // fallback to 5 seconds if duration is invalid
			const secondsPerPx = duration / width
			let newStart = initial.start
			let newEnd = initial.end
			if (edge === 'start') {
				newStart = clamp(initial.start + dx * secondsPerPx, 0, initial.end - 0.1)
			} else {
				newEnd = clamp(initial.end + dx * secondsPerPx, initial.start + 0.1, duration)
			}
			// Ensure valid numbers
			if (isNaN(newStart) || isNaN(newEnd)) {
				console.warn('Invalid trim values:', { newStart, newEnd, dx, secondsPerPx, duration })
				return
			}
			const updated = { ...clip, start: newStart, end: newEnd }
			console.log('Trim update:', { edge, dx, secondsPerPx, newStart, newEnd, duration })
			onUpdate(updated)
			if (isHover) onHover(updated)
		}
		const onUp = () => {
			window.removeEventListener('mousemove', onMove)
			window.removeEventListener('mouseup', onUp)
		}
		window.addEventListener('mousemove', onMove)
		window.addEventListener('mouseup', onUp)
	}

	const onMouseMove: React.MouseEventHandler<HTMLDivElement> = (e) => {
		const el = containerRef.current
		if (!el) return
		const rect = el.getBoundingClientRect()
		const x = Math.max(0, Math.min(e.clientX - rect.left, rect.width))
		setIndicatorX(x)
		
		// Update video frame based on mouse position
		if (clip.type === 'video' && videoRef.current) {
			const percentage = x / rect.width
			const targetTime = clip.start + (clip.end - clip.start) * percentage
			videoRef.current.currentTime = targetTime
		}
	}


	return (
		<div
			ref={containerRef}
			onMouseEnter={() => { setIsHover(true); onHover(clip) }}
			onMouseLeave={() => { setIsHover(false); setIndicatorX(null); onLeave() }}
			onMouseMove={onMouseMove}
			onDragStart={() => onDragStart(clip.id)}
			onDragEnd={onDragEnd}
			onDragOver={() => onDragOver(clip.id)}
			draggable
			className="relative shrink-0 rounded border border-white/20 bg-black/40 overflow-hidden cursor-move"
			style={{ 
				width: `${Math.max(20, (clip.end - clip.start) / clip.duration * 200)}px`,
				height: '80px'
			}}
		>
			{clip.type === 'gif' ? (
				<img src={clip.url} alt={clip.name} className="w-full h-full object-cover" />
			) : (
				<video 
					ref={videoRef}
					src={clip.url} 
					className="w-full h-full object-cover" 
					muted 
					playsInline 
					preload="metadata"
				/>
			)}
			{/* Trim handles with larger hit area */}
			<div className="absolute inset-y-0 left-0 w-3 -ml-1 bg-[rgb(239,207,80)]/80 cursor-ew-resize" onMouseDown={startResize('start')} />
			<div className="absolute inset-y-0 right-0 w-3 -mr-1 bg-[rgb(239,207,80)]/80 cursor-ew-resize" onMouseDown={startResize('end')} />
			{/* Hover position indicator */}
			{indicatorX != null && (
				<div className="absolute inset-y-0 w-px bg-[rgb(239,207,80)]" style={{ left: indicatorX }} />
			)}
			<div className="absolute bg-black/60 text-white text-[10px] px-1 bottom-1 left-1 right-1 truncate">{clip.name}</div>
			<div className="absolute bg-black/60 text-white text-[8px] px-1 top-1 right-1">{`${isNaN(clip.end - clip.start) ? '0.0' : (clip.end - clip.start).toFixed(1)}s`}</div>
		</div>
	)
}

// New VideoPreview component that shows exact frame at position
const VideoPreview = React.forwardRef<HTMLVideoElement, { clip: TimelineClip; position: number }>(({ clip, position }, ref) => {
    const videoRef = useRef<HTMLVideoElement | null>(null)
    
    useEffect(() => {
        const video = videoRef.current
        if (!video) return
        
        const updateFrame = () => {
            if (video.readyState >= 2) { // HAVE_CURRENT_DATA
                video.currentTime = position
            }
        }
        
        updateFrame()
        video.addEventListener('loadedmetadata', updateFrame)
        video.addEventListener('canplay', updateFrame)
        
        return () => {
            video.removeEventListener('loadedmetadata', updateFrame)
            video.removeEventListener('canplay', updateFrame)
        }
    }, [position, clip.url])
    
    if (clip.type === 'gif') {
        return <img src={clip.url} alt={clip.name} className="max-h-[300px] object-contain" />
    }
    
    return (
        <video 
            ref={(el) => {
                videoRef.current = el
                if (ref) {
                    if (typeof ref === 'function') ref(el)
                    else ref.current = el
                }
            }}
            src={clip.url} 
            className="max-h-[300px] object-contain" 
            muted 
            playsInline 
            preload="metadata"
		/>
	)
})
VideoPreview.displayName = 'VideoPreview'

async function getVideoDuration(url: string): Promise<number> {
    return new Promise((resolve, reject) => {
        const v = document.createElement('video')
        v.preload = 'metadata'
        v.src = url
        const onLoaded = () => {
            const d = v.duration
            cleanup()
            if (isFinite(d) && !isNaN(d)) resolve(d)
            else resolve(0)
        }
        const onError = () => { cleanup(); reject(new Error('duration probe failed')) }
        const cleanup = () => {
            v.removeEventListener('loadedmetadata', onLoaded)
            v.removeEventListener('error', onError)
            // revoke if blob URL
            try { if (url.startsWith('blob:')) URL.revokeObjectURL(url) } catch {}
        }
        v.addEventListener('loadedmetadata', onLoaded)
        v.addEventListener('error', onError)
    })
}
