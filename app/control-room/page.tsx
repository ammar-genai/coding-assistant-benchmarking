import type { Metadata } from 'next';
import { ControlRoom } from './control-room';
import './control-room.css';

export const metadata: Metadata = {
  title: 'AI Control Room | Coding Intelligence Field Study',
  description: 'Replay a real multi-assistant operations incident across Astra, Qwen, Sonnet, Opus, Sol, and GLM.',
};
export default function ControlRoomPage() { return <ControlRoom />; }
