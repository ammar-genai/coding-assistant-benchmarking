import type { Metadata } from 'next';
import { OperationsApp } from './operations-app';
import './operations.css';

export const metadata: Metadata = {
  title: 'Trade Operations | Recovery Lab',
  description: 'A synthetic trade operations simulator with durable booking, reconciliation and incident replay.',
};
export default function OperationsPage() { return <OperationsApp />; }
