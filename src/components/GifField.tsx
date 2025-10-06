'use client'

import { useEffect, useMemo, useRef } from 'react'

type GifItem = {
	url: string
	width: number
	height: number
	x: number
	y: number
	opacity: number
}

function randomBetween(min: number, max: number) {
	return Math.random() * (max - min) + min
}

export default function GifField({ gifs }: { gifs: string[] }) {
	const canvasRef = useRef<HTMLCanvasElement | null>(null)
	const images = useMemo(() => {
		if (typeof window === 'undefined') return []
		return gifs.map((url) => {
			const img = new Image()
			img.src = url
			return img
		})
	}, [gifs])

	useEffect(() => {
		const canvas = canvasRef.current
		if (!canvas) return
		const ctx = canvas.getContext('2d')
		if (!ctx) return

		let animationFrame = 0
		let pointer = { x: 0, y: 0 }
		const DPR = Math.min(2, window.devicePixelRatio || 1)

		const resize = () => {
			canvas.width = Math.floor(canvas.clientWidth * DPR)
			canvas.height = Math.floor(canvas.clientHeight * DPR)
		}
		resize()
		window.addEventListener('resize', resize)

		const sprites: GifItem[] = images.map((img) => ({
			url: img.src,
			width: randomBetween(60, 120) * DPR,
			height: randomBetween(60, 120) * DPR,
			x: randomBetween(0, canvas.width),
			y: randomBetween(0, canvas.height),
			opacity: randomBetween(0.5, 0.8),
		}))

		const draw = () => {
			ctx.clearRect(0, 0, canvas.width, canvas.height)

			// soft connecting lines
			ctx.lineWidth = 1 * DPR
			ctx.strokeStyle = 'rgba(255,255,255,0.08)'
			ctx.beginPath()
			for (let i = 0; i < sprites.length; i++) {
				for (let j = i + 1; j < sprites.length; j++) {
					const a = sprites[i]
					const b = sprites[j]
					const dx = a.x - b.x
					const dy = a.y - b.y
					const dist = Math.hypot(dx, dy)
					if (dist < 220 * DPR) {
						const alpha = 1 - dist / (220 * DPR)
						ctx.moveTo(a.x, a.y)
						ctx.lineTo(b.x, b.y)
						// use globalAlpha per segment
						ctx.strokeStyle = `rgba(255,255,255,${0.04 + alpha * 0.06})`
						ctx.stroke()
					}
				}
			}

			// draw gifs with subtle parallax drift
			sprites.forEach((s, idx) => {
				const img = images[idx]
				const parallax = 0.02
				const px = s.x + (pointer.x - canvas.width / 2) * parallax
				const py = s.y + (pointer.y - canvas.height / 2) * parallax
				ctx.globalAlpha = s.opacity
				if (img.complete) {
					ctx.drawImage(img, px - s.width / 2, py - s.height / 2, s.width, s.height)
				}
			})

			ctx.globalAlpha = 1
			animationFrame = requestAnimationFrame(draw)
		}

		const onMove = (e: MouseEvent) => {
			const rect = canvas.getBoundingClientRect()
			pointer.x = (e.clientX - rect.left) * DPR
			pointer.y = (e.clientY - rect.top) * DPR
		}

		canvas.addEventListener('mousemove', onMove)
		animationFrame = requestAnimationFrame(draw)

		return () => {
			cancelAnimationFrame(animationFrame)
			canvas.removeEventListener('mousemove', onMove)
			window.removeEventListener('resize', resize)
		}
	}, [images])

	return <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />
}


