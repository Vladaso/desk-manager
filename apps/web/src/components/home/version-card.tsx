import { Card, CardContent } from '@/components/ui/card'

export default function VersionCard() {
  return (
    <Card className="py-4 px-0 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 shadow-lg border-neutral-200 dark:border-neutral-800">
      <CardContent>
        <p className="text-xs text-muted-foreground">Desky v1.0.0</p>
        <p className="text-xs text-muted-foreground">© 2025 All rights reserved</p>
      </CardContent>
    </Card>
  )
}
