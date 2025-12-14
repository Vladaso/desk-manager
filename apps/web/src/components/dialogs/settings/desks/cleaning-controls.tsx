import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { MIN_HEIGHT_DEFAULT, MAX_HEIGHT_DEFAULT } from '@desk-manager/shared'

type CleaningControlsProps = {
  onBulkMove: (positionMm: number) => void
  isPending: boolean
}

export function CleaningControls({ onBulkMove, isPending }: CleaningControlsProps) {
  return (
    <Card className="shadow-none">
      <CardHeader>
        <CardTitle className="text-sm">Cleaning controls</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-wrap gap-2 items-center">
        <Button
          size="sm"
          variant="secondary"
          onClick={() => onBulkMove(MIN_HEIGHT_DEFAULT)}
          disabled={isPending}
        >
          All to low ({MIN_HEIGHT_DEFAULT} mm)
        </Button>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => onBulkMove(MAX_HEIGHT_DEFAULT)}
          disabled={isPending}
        >
          All to high ({MAX_HEIGHT_DEFAULT} mm)
        </Button>
        <div className="flex items-center gap-2">
          <Input
            type="number"
            min={MIN_HEIGHT_DEFAULT}
            max={MAX_HEIGHT_DEFAULT}
            placeholder="Custom mm"
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                const target = Number((event.target as HTMLInputElement).value)
                if (!Number.isNaN(target)) {
                  onBulkMove(target)
                }
              }
            }}
          />
          <span className="text-xs text-muted-foreground">Press Enter to apply to all desks</span>
        </div>
      </CardContent>
    </Card>
  )
}
