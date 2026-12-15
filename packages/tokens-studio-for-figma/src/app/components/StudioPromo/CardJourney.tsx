import React from 'react';
import {
  Button, Label, Stack, TextInput, ToggleGroup,
} from '@tokens-studio/ui';
import { saveAs } from 'file-saver';
import { Download } from 'iconoir-react';
import { styled } from '@/stitches.config';
import Modal from '../Modal';
import { track } from '@/utils/analytics';
import { usePromoTokens } from '@/app/hooks/usePromoTokens';
import { buildSystemCard } from '@/utils/studioPromo/systemCard';
import {
  CardStyle, CARD_HEIGHT, CARD_WIDTH, drawSystemCard,
} from './drawSystemCard';
import { EmptyFile, Fine, Intro } from './kit';

const Canvas = styled('canvas', {
  display: 'block', width: '100%', height: 'auto', borderRadius: '$medium',
});

// A picture of the system that people want to post. Every share carries the Tokens Studio name.
export function CardJourney({ onClose }: { onClose: () => void }) {
  const { tokens, setCount, themeCount } = usePromoTokens();
  const canvas = React.useRef<HTMLCanvasElement>(null);
  const [name, setName] = React.useState('Our design system');
  const [style, setStyle] = React.useState<CardStyle>('pink');
  const card = React.useMemo(() => buildSystemCard(tokens, setCount, themeCount), [tokens, setCount, themeCount]);

  React.useEffect(() => {
    const draw = () => canvas.current && drawSystemCard(canvas.current, card, name, style);
    draw();
    // The first draw can happen before Inter has loaded.
    document.fonts?.ready.then(draw);
  }, [card, name, style]);

  const handleName = React.useCallback((event: React.ChangeEvent<HTMLInputElement>) => setName(event.target.value), []);
  const handleStyle = React.useCallback((next: CardStyle) => {
    if (next) setStyle(next);
  }, []);
  const handleDownload = React.useCallback(() => {
    canvas.current?.toBlob((blob) => {
      if (!blob) return;
      saveAs(blob, 'design-system-card.png');
      track('Studio System Card Downloaded', { archetype: card.archetype, style });
    });
  }, [card.archetype, style]);

  return (
    <Modal
      size="large"
      isOpen
      showClose
      close={onClose}
      title="Your system card"
      stickyFooter
      footer={(
        <Stack direction="row" justify="end" gap={3}>
          <Button variant="secondary" onClick={onClose}>Close</Button>
          <Button variant="primary" icon={<Download />} onClick={handleDownload} disabled={tokens.length === 0}>Download picture</Button>
        </Stack>
      )}
    >
      {tokens.length === 0 ? <EmptyFile>Your card is drawn from your tokens. Add a few and come back.</EmptyFile> : (
        <Stack direction="column" gap={4}>
          <Intro>A picture of your design system, drawn from this file. Post it, or put it in your next team update.</Intro>
          <Canvas
            ref={canvas}
            width={CARD_WIDTH}
            height={CARD_HEIGHT}
            role="img"
            aria-label={`${name}: ${card.archetype}. ${card.tokens} tokens, ${card.sets} sets, ${card.connected}% linked.`}
            data-testid="system-card"
          />
          <Stack direction="row" gap={3} align="end">
            <Stack direction="column" gap={2} css={{ flexGrow: 1 }}>
              <Label htmlFor="card-name">Name on the card</Label>
              <TextInput id="card-name" value={name} onChange={handleName} maxLength={40} />
            </Stack>
            <ToggleGroup type="single" value={style} onValueChange={handleStyle}>
              <ToggleGroup.Item iconOnly={false} value="pink">Pink</ToggleGroup.Item>
              <ToggleGroup.Item iconOnly={false} value="ink">Dark</ToggleGroup.Item>
              <ToggleGroup.Item iconOnly={false} value="paper">Light</ToggleGroup.Item>
            </ToggleGroup>
          </Stack>
          <Fine>The picture shows your colours and the name of your most used token. It stays on your computer until you share it.</Fine>
        </Stack>
      )}
    </Modal>
  );
}
