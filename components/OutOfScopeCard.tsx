'use client';

import { AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';

interface OutOfScopeCardProps {
  message: string;
  onTryAgain: () => void;
  /** Defaults to “Outside My Expertise” (out-of-scope product ideas). */
  title?: string;
  /** Set to null to hide the footer hint. */
  footerText?: string | null;
}

export function OutOfScopeCard({
  message,
  onTryAgain,
  title = 'Outside My Expertise',
  footerText,
}: OutOfScopeCardProps) {
  const footer =
    footerText === undefined
      ? 'I specialise in web apps, SaaS, AI agents, and automated workflows for solo builders.'
      : footerText;

  return (
    <div className="flex flex-col items-center justify-center min-h-full px-6 py-12 fade-in">
      <Card className="w-full max-w-lg text-center border-border overflow-hidden">
        <CardHeader className="flex flex-col items-center gap-2 pt-8 pb-4">
          <div className="w-14 h-14 rounded-2xl bg-orange-50 dark:bg-orange-500/10 border border-orange-200 dark:border-orange-500/20 flex items-center justify-center mb-2">
            <AlertCircle className="w-7 h-7 text-orange-500 dark:text-orange-400" />
          </div>
          <CardTitle className="text-4xl">
            {title}
          </CardTitle>
          <CardDescription className="text-sm leading-relaxed text-balance px-4">
            {message}
          </CardDescription>
        </CardHeader>

        <CardContent className="flex flex-col items-center pb-8">
          <Button onClick={onTryAgain} className="gap-2 cursor-pointer h-10 w-full max-w-xs shadow-sm">
            Try a Different Idea
          </Button>
        </CardContent>

        {footer ? (
          <CardFooter className="bg-muted/40 border-t border-border px-6 py-4 flex justify-center">
            <p className="text-xs text-muted-foreground text-balance">{footer}</p>
          </CardFooter>
        ) : null}
      </Card>
    </div>
  );
}