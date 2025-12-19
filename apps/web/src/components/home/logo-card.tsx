import { Card, CardContent } from '@/components/ui/card'

export default function LogoCard() {
  return (
    <Card className="py-4 px-0 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 shadow-lg border-neutral-200 dark:border-neutral-800">
      <CardContent>
        <div className="flex items-center gap-2">
          <div className="flex flex-col items-start text-left">
            <span className="text-sm font-semibold leading-none">Desky</span>
            <span
              className="text-xs text-muted-foreground mt-1"
              data-testid="smart-desk-management"
            >
              Smart Desk Management
            </span>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
