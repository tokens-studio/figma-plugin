import React from 'react';
import { Stack } from '@tokens-studio/ui';
import { styled } from '@/stitches.config';
import { track } from '@/utils/analytics';
import { usePromoTokens } from '@/app/hooks/usePromoTokens';
import {
  CODE_FORMATS, CodeFormatId, CodeLine, tokensToCode,
} from '@/utils/studioPromo/tokensToCode';
import {
  CopyButton, EmptyFile, Fine, Intro, JourneyActions, Mono, OptionTile, Panel, Swatch,
} from './kit';

const Formats = styled('div', {
  display: 'grid',
  gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
  gap: '$2',
});

const FileBar = styled('div', {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  padding: '$2 $2 $2 $4',
  borderBottom: '1px solid $borderSubtle',
  backgroundColor: '$bgDefault',
  fontSize: '$xsmall',
});

const Code = styled('pre', {
  margin: 0,
  padding: '$3 0',
  height: 216,
  overflow: 'auto',
  fontFamily: '$mono',
  fontSize: '$xsmall',
  lineHeight: 1.7,
  color: '$fgMuted',
  tabSize: 2,
});

const Row = styled('div', {
  display: 'grid', gridTemplateColumns: '28px max-content', alignItems: 'center', whiteSpace: 'pre', paddingRight: '$4',
});
const Gutter = styled('span', { display: 'flex', justifyContent: 'center' });
const Value = styled('span', { color: '$fgDefault' });

function Line({ line }: { line: CodeLine }) {
  const at = line.value ? line.text.lastIndexOf(line.value) : -1;
  return (
    <Row>
      <Gutter>{line.color && <Swatch css={{ width: 10, height: 10 }} style={{ backgroundColor: line.color }} />}</Gutter>
      <span>
        {at < 0 ? (line.text || ' ') : (
          <>
            {line.text.slice(0, at)}
            <Value>{line.value}</Value>
            {line.text.slice(at + line.value!.length)}
          </>
        )}
      </span>
    </Row>
  );
}

type Props = { onClose: () => void; campaign: string; closeLabel?: string };

// The user's own tokens as code, in the eight formats Studio exports.
export function CodePreview({ onClose, campaign, closeLabel }: Props) {
  const { tokens } = usePromoTokens();
  const [format, setFormat] = React.useState<CodeFormatId>('css');
  const preview = React.useMemo(() => tokensToCode(tokens, format), [tokens, format]);
  const current = CODE_FORMATS.find((item) => item.id === format)!;
  const text = React.useMemo(() => preview.lines.map((line) => line.text).join('\n'), [preview]);

  const handleFormat = React.useCallback((next: CodeFormatId) => {
    track('Studio Code Format Previewed', { format: next });
    setFormat(next);
  }, []);

  return (
    <Stack direction="column" gap={4} data-testid="code-preview">
      <Intro>These are your tokens as code. Studio writes the files for every platform, so you don’t need Style Dictionary or a build script.</Intro>
      <Formats>
        {CODE_FORMATS.map((item) => (
          <OptionTile key={item.id} value={item.id} selected={item.id === format} onSelect={handleFormat} testId={`code-format-${item.id}`}>
            {item.name}
          </OptionTile>
        ))}
      </Formats>
      {preview.shown === 0 ? <EmptyFile>Add a few tokens and their code shows up here.</EmptyFile> : (
        <Panel>
          <FileBar>
            <Mono>{current.file}</Mono>
            <CopyButton text={text} what={`code-${format}`} />
          </FileBar>
          <Code className="content" data-testid="code-preview-lines">
            {/* eslint-disable-next-line react/no-array-index-key */}
            {preview.lines.map((line, i) => <Line key={i} line={line} />)}
          </Code>
        </Panel>
      )}
      <Fine>
        {preview.shown < preview.total
          ? `A sample of ${preview.shown} of your ${preview.total} tokens, made in the plugin. Studio exports all of them, with your themes.`
          : 'A preview made in the plugin. Studio exports these with your themes.'}
      </Fine>
      <JourneyActions campaign={campaign} section="exports" openLabel="Open exports in Studio" onClose={onClose} closeLabel={closeLabel} />
    </Stack>
  );
}
