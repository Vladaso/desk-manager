import { Text } from 'tamagui'
import * as DropdownMenu from 'zeego/dropdown-menu'
import type { Desk } from '../../../backend/src/db/schema'
import { ChevronDown } from '@tamagui/lucide-icons'
import { TouchableOpacity } from 'react-native'

interface DeskSelectorProps {
  desks: Desk[]
  selectedDeskId: string | null
  onDeskSelect: (deskId: string) => void
}

export default function DeskSelector({ desks, selectedDeskId, onDeskSelect }: DeskSelectorProps) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger>
        <TouchableOpacity
          style={{
            flexDirection: 'row',
            justifyContent: 'center',
            alignItems: 'center',
            gap: 4,
          }}
          activeOpacity={0.7}
          hitSlop={10}
        >
          <Text>
            {selectedDeskId
              ? desks.find((desk) => desk.id === selectedDeskId)?.name
              : 'Select Desk'}
          </Text>
          <ChevronDown strokeWidth={1.5} size={24} />
        </TouchableOpacity>
      </DropdownMenu.Trigger>

      <DropdownMenu.Content>
        <DropdownMenu.Label>Your desks</DropdownMenu.Label>

        {desks.map((desk, index) => (
          <DropdownMenu.Item key={`${desk.id}-${index}`} onSelect={() => onDeskSelect(desk.id)}>
            <DropdownMenu.ItemTitle>{desk.name}</DropdownMenu.ItemTitle>

            {selectedDeskId === desk.id ? (
              <DropdownMenu.ItemIcon
                ios={{
                  name: 'checkmark',
                }}
                androidIconName="done"
              />
            ) : null}
          </DropdownMenu.Item>
        ))}
      </DropdownMenu.Content>
    </DropdownMenu.Root>
  )
}
