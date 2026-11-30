import { useState, type FormEvent } from 'react';
import { commentsApi } from '../../api/comments';
import { getErrorMessage } from '../../api/errors';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import type { Comment } from '../../types/ticket';
import { formatDateTime, initials } from '../../utils/format';
import { LIMITS } from '../../utils/validation';
import { RoleBadge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { TextAreaField } from '../ui/FormField';
import { EmptyState } from '../ui/States';

interface CommentsSectionProps {
  ticketId: number;
  comments: Comment[];
  canComment: boolean;
  onAdded: (comment: Comment) => void;
}

export function CommentsSection({ ticketId, comments, canComment, onAdded }: CommentsSectionProps) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [text, setText] = useState('');
  const [error, setError] = useState<string>();
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return setError('Comment cannot be empty');
    if (trimmed.length > LIMITS.comment.max) {
      return setError(`Comment must be at most ${LIMITS.comment.max} characters`);
    }
    setSubmitting(true);
    setError(undefined);
    try {
      const comment = await commentsApi.add(ticketId, trimmed);
      onAdded(comment);
      setText('');
      showToast('success', 'Comment added');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card title={`Comments (${comments.length})`}>
      {comments.length === 0 ? (
        <EmptyState title="No comments yet" description="Use comments to communicate about this ticket." />
      ) : (
        <ol className="space-y-4">
          {comments.map((comment) => {
            const mine = comment.author.id === user?.id;
            return (
              <li key={comment.id} className="flex gap-3">
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                    mine ? 'bg-blue-100 text-blue-800' : 'bg-slate-200 text-slate-700'
                  }`}
                  aria-hidden
                >
                  {initials(comment.author.full_name)}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-slate-900">{comment.author.full_name}</span>
                    {comment.author.role !== 'employee' && <RoleBadge role={comment.author.role} />}
                    <time className="text-xs text-slate-500" dateTime={comment.created_at}>
                      {formatDateTime(comment.created_at)}
                    </time>
                  </div>
                  <p className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-700">{comment.comment}</p>
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {canComment ? (
        <form onSubmit={handleSubmit} className="mt-5 space-y-2 border-t border-slate-200 pt-4" noValidate>
          <TextAreaField
            label="Add a comment"
            rows={3}
            value={text}
            onChange={(event) => setText(event.target.value)}
            maxLength={LIMITS.comment.max}
            error={error}
            hint={`${text.length}/${LIMITS.comment.max} characters`}
          />
          <div className="flex justify-end">
            <Button type="submit" loading={submitting} disabled={!text.trim()}>
              Post comment
            </Button>
          </div>
        </form>
      ) : (
        <p className="mt-4 border-t border-slate-200 pt-4 text-sm text-slate-500">
          This ticket is closed. Reopen it to add comments.
        </p>
      )}
    </Card>
  );
}
