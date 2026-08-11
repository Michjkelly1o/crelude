import type { LucideIcon } from 'lucide-react';
import { FeaturedIcon } from '@/components/ui/featured-icon';
import { cn } from '@/lib/utils';

export function SectionWrapper({
  icon: Icon,
  title,
  children,
  className,
}: {
  icon: LucideIcon;
  title: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col gap-4', className)}>
      <div className="flex w-full items-center gap-3">
        <FeaturedIcon icon={Icon} type="sm" className="shrink-0" />
        <h2 className="text-lg font-semibold tracking-normal text-foreground">{title}</h2>
      </div>
      {children}
    </div>
  );
}
