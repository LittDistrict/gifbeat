"use client"

import { AnimatePresence, motion } from "framer-motion";

export default function RouteTransition({ children }: { children: React.ReactNode }) {
	return (
		<AnimatePresence mode="wait" initial={false}>
			<motion.main
				key="route"
				initial={{ opacity: 0 }}
				animate={{ opacity: 1 }}
				exit={{ opacity: 0 }}
				transition={{ duration: 0.35, ease: "easeInOut" }}
				className="min-h-screen"
			>
				{children}
			</motion.main>
		</AnimatePresence>
	);
}


