import type { Metadata } from 'next';
import { AdaptiveRouting } from './adaptive-routing';
import './adaptive-routing.css';

export const metadata: Metadata = {
  title: 'Adaptive Routing Lab | Coding Intelligence Field Study',
  description: 'Explore how task complexity, risk, testability, and cost policy change a multi-assistant coding workflow.',
};

export default function AdaptiveRoutingPage() { return <AdaptiveRouting />; }
