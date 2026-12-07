import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Eye,
  Flame,
  Loader2,
  XCircle,
} from 'lucide-react';
import {
  ComplaintStatus,
  PriorityLevel,
  SentimentLabel,
  UrgencyLevel,
} from '../../types';

export function StatusIndicator({ status }: { status: ComplaintStatus }) {
  switch (status) {
    case 'Pending':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 whitespace-nowrap">
          <Clock className="w-3.5 h-3.5 shrink-0" />
          Pending
        </span>
      );
    case 'Under Review':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-700 whitespace-nowrap">
          <Eye className="w-3.5 h-3.5 shrink-0" />
          Under Review
        </span>
      );
    case 'In Progress':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 whitespace-nowrap">
          <Loader2 className="w-3.5 h-3.5 shrink-0" />
          In Progress
        </span>
      );
    case 'Resolved':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 whitespace-nowrap">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          Resolved
        </span>
      );
    case 'Rejected':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-700 whitespace-nowrap">
          <XCircle className="w-3.5 h-3.5 shrink-0" />
          Rejected
        </span>
      );
  }
}

export function PriorityIndicator({ priority }: { priority: PriorityLevel }) {
  switch (priority) {
    case 'Urgent':
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700 whitespace-nowrap">
          <Flame className="w-3.5 h-3.5 shrink-0" />
          Urgent
        </span>
      );
    case 'High':
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 whitespace-nowrap">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          High
        </span>
      );
    case 'Medium':
      return (
        <span className="text-xs font-medium text-blue-700 whitespace-nowrap">
          Medium
        </span>
      );
    case 'Low':
      return (
        <span className="text-xs font-medium text-slate-600 whitespace-nowrap">
          Low
        </span>
      );
  }
}

export function UrgencyIndicator({ urgency }: { urgency: UrgencyLevel }) {
  const colorMap: Record<UrgencyLevel, string> = {
    Emergency: 'text-rose-700 font-semibold',
    High: 'text-amber-700 font-semibold',
    Medium: 'text-blue-700 font-medium',
    Low: 'text-slate-600 font-medium',
  };
  return (
    <span className={`text-xs whitespace-nowrap ${colorMap[urgency]}`}>
      {urgency}
    </span>
  );
}

export function SentimentText({ sentiment }: { sentiment: SentimentLabel }) {
  const colorMap: Record<SentimentLabel, string> = {
    Negative: 'text-rose-700 font-medium',
    Neutral: 'text-slate-600 font-medium',
    Positive: 'text-teal-700 font-medium',
  };
  return (
    <span className={`text-xs whitespace-nowrap ${colorMap[sentiment]}`}>
      {sentiment}
    </span>
  );
}
