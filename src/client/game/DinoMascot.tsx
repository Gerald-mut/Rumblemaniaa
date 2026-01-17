import { motion, useMotionValue, useTransform } from 'framer-motion';
import { useEffect, useState } from 'react';

type MascotState = 'IDLE' | 'HAPPY' | 'SAD';

interface DinoMascotProps {
  state: MascotState;
}

export const DinoMascot = ({ state }: DinoMascotProps) => {
  const [isHovered, setIsHovered] = useState(false);
  
  // Mouse tracking
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
       const { clientX, clientY } = e;
       const centerX = window.innerWidth / 2;
       const centerY = window.innerHeight / 2;
       mouseX.set(clientX - centerX);
       mouseY.set(clientY - centerY);
    };
    window.addEventListener('mousemove', handleMouseMove);
    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, [mouseX, mouseY]);

  // Eye movement range
  const eyeX = useTransform(mouseX, [-500, 500], [-8, 8]);
  const eyeY = useTransform(mouseY, [-500, 500], [-8, 8]);

  const variants = {
    IDLE: { 
        y: [0, -5, 0],
        transition: { repeat: Infinity, duration: 2, ease: "easeInOut" }
    },
    HAPPY: {
        scale: [1, 1.2, 1],
        rotate: [0, -10, 10, 0],
        transition: { duration: 0.5 }
    },
    SAD: {
        x: [-5, 5, -5, 5, 0],
        backgroundColor: "#a0aec0", // blue-ish gray
        transition: { duration: 0.5 }
    }
  };

  return (
    <div className="relative w-32 h-32 select-none pointer-events-auto cursor-pointer"
         onMouseEnter={() => setIsHovered(true)}
         onMouseLeave={() => setIsHovered(false)}
         onClick={() => setIsHovered(!isHovered)} // Toggle wink/spin
    >
      <motion.div
        className={`w-full h-full rounded-2xl border-4 border-black relative transition-colors duration-300 ${state === 'SAD' ? 'bg-blue-200' : 'bg-green-400'}`}
        variants={variants}
        animate={isHovered ? { rotate: 360 } : state}
      >
        {/* Head Shape */}
        <div className="absolute top-0 w-full h-2/3 bg-inherit rounded-t-xl" />
        
        {/* Eyes Container */}
        <div className="absolute flex gap-4 top-8 left-6">
            <motion.div className="relative w-8 h-8 bg-white border-2 border-black rounded-full" style={{ x: eyeX, y: eyeY }}>
                <div className="absolute w-3 h-3 bg-black rounded-full top-2 left-2" />
                {isHovered && <div className="absolute top-0 w-full h-full bg-green-400 rounded-full animate-ping opacity-20"/>} 
            </motion.div>
            <motion.div className="relative w-8 h-8 bg-white border-2 border-black rounded-full" style={{ x: eyeX, y: eyeY }}>
                <motion.div 
                    className="absolute w-3 h-3 bg-black rounded-full top-2 left-2" 
                    animate={isHovered ? { scaleY: 0.1 } : { scaleY: 1 }} // Wink
                />
            </motion.div>
        </div>

        {/* Mouth */}
        <motion.div 
            className="absolute bg-black rounded-b-full bottom-8 left-10"
            animate={state === 'HAPPY' ? { height: 20, width: 40, borderRadius: "0 0 50px 50px" } : 
                     state === 'SAD' ? { height: 10, width: 30, borderRadius: "50px 50px 0 0", y: 5 } : 
                     { height: 4, width: 30, borderRadius: "10px" }}
        />
        
        {/* Teardrop for SAD */}
        {state === 'SAD' && (
             <motion.div 
                className="absolute w-4 h-6 bg-blue-500 rounded-t-full rounded-b-full top-16 left-4"
                initial={{ opacity: 0, y: 0 }}
                animate={{ opacity: [0, 1, 0], y: 20 }}
                transition={{ repeat: Infinity, duration: 1 }}
             />
        )}
        
        {/* Confetti/Stars for HAPPY */}
         {state === 'HAPPY' && (
             <>
                <motion.div className="absolute text-2xl -top-8 left-0">⭐</motion.div>
                <motion.div className="absolute text-2xl -top-4 right-0">✨</motion.div>
             </>
        )}

      </motion.div>
    </div>
  );
};
