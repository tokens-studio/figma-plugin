import React from 'react';
import { Stack, ToggleGroup } from '@tokens-studio/ui';
import { styled } from '@/stitches.config';
import Modal from '../Modal';
import { track } from '@/utils/analytics';
import { usePromoTokens } from '@/app/hooks/usePromoTokens';
import { useStudioPromoStore } from '@/app/store/useStudioPromoStore';
import {
  Answer, answerQuestion, Question, questionText, suggestQuestions,
} from '@/utils/studioPromo/askTokens';
import {
  CopyButton, EmptyFile, Fine, Intro, JourneyActions, Mono, Panel, Rise, Swatch, Tile,
} from './kit';

const MCP_URL = 'https://api-production.tokens.studio/mcp';

const CLIENTS = [
  {
    id: 'claude-code',
    name: 'Claude Code',
    setup: `claude mcp add --transport http tokens-studio ${MCP_URL}`,
    how: 'Run this in your terminal.',
  },
  {
    id: 'cursor',
    name: 'Cursor',
    setup: JSON.stringify({ mcpServers: { 'tokens-studio': { url: MCP_URL } } }, null, 2),
    how: 'Add this to ~/.cursor/mcp.json.',
  },
  {
    id: 'claude',
    name: 'Claude app',
    setup: MCP_URL,
    how: 'In Claude, open Customize, then Connectors, and add this address as a custom connector.',
  },
];

const Chat = styled('div', {
  display: 'flex', flexDirection: 'column', gap: '$3', minHeight: 176, padding: '$4',
});

const Asked = styled('div', {
  alignSelf: 'flex-end',
  maxWidth: '85%',
  padding: '$3 $4',
  borderRadius: '$medium',
  backgroundColor: '$accentBg',
  fontSize: '$small',
  lineHeight: 1.45,
  overflowWrap: 'anywhere',
});

const Replied = styled('div', { fontSize: '$small', lineHeight: 1.5, overflowWrap: 'anywhere' });

const AnswerLine = styled('div', {
  display: 'grid',
  gridTemplateColumns: '12px max-content minmax(0, 1fr)',
  alignItems: 'center',
  gap: '$3',
  padding: '$2 0',
  fontSize: '$xsmall',
  '& > :last-child': {
    color: '$fgMuted', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
  },
});

const Setup = styled('pre', {
  margin: 0,
  padding: '$3 $4',
  maxHeight: 120,
  overflow: 'auto',
  fontFamily: '$mono',
  fontSize: '$xsmall',
  lineHeight: 1.6,
  whiteSpace: 'pre-wrap',
  wordBreak: 'break-word',
});

function QuestionButton({ question, onAsk }: { question: Question; onAsk: (question: Question) => void }) {
  const handleClick = React.useCallback(() => onAsk(question), [onAsk, question]);
  return <Tile type="button" onClick={handleClick} css={{ overflowWrap: 'anywhere' }} data-testid={`ask-${question.kind}`}>{questionText(question)}</Tile>;
}

function Reply({ answer }: { answer: Answer }) {
  return (
    <Rise>
      <Replied>{answer.text}</Replied>
      {answer.rows.length > 0 && (
        <Stack direction="column" css={{ marginTop: '$2' }}>
          {answer.rows.map((item) => (
            <AnswerLine key={item.name}>
              {item.color ? <Swatch style={{ backgroundColor: item.color }} /> : <span />}
              <Mono>{item.name}</Mono>
              <span>{item.note}</span>
            </AnswerLine>
          ))}
          {answer.more > 0 && <Fine>{`and ${answer.more} more`}</Fine>}
        </Stack>
      )}
    </Rise>
  );
}

// What an AI agent can do with the system, answered from this file. No model and no network involved.
export function AskJourney({ onClose }: { onClose: () => void }) {
  const { tokens } = usePromoTokens();
  const preset = useStudioPromoStore((state) => state.journey?.question);
  const suggestions = React.useMemo(() => suggestQuestions(tokens), [tokens]);
  const [question, setQuestion] = React.useState<Question | null>(preset ?? suggestions[0] ?? null);
  const [client, setClient] = React.useState(CLIENTS[0].id);
  const answer = React.useMemo(() => (question ? answerQuestion(question, tokens) : null), [question, tokens]);
  const current = CLIENTS.find((item) => item.id === client)!;
  const others = suggestions.filter((item) => !question || questionText(item) !== questionText(question));

  const handleAsk = React.useCallback((next: Question) => {
    track('Studio Question Asked', { kind: next.kind });
    setQuestion(next);
  }, []);
  const handleClient = React.useCallback((next: string) => {
    if (next) setClient(next);
  }, []);

  return (
    <Modal
      size="large"
      isOpen
      showClose
      close={onClose}
      title="Let your AI agent read your tokens"
      stickyFooter
      footer={<JourneyActions campaign="ask" section="mcp-cli" openLabel="Open agent setup in Studio" onClose={onClose} />}
    >
      <Stack direction="column" gap={4}>
        <Intro>Connected to Studio, Claude or Cursor can look things up in your design system instead of guessing. Try it on this file:</Intro>
        {question && answer ? (
          <Panel>
            <Chat key={questionText(question)} aria-live="polite">
              <Asked>{questionText(question)}</Asked>
              <Reply answer={answer} />
            </Chat>
          </Panel>
        ) : <EmptyFile>Add a few tokens to try a question.</EmptyFile>}
        {others.length > 0 && (
          <Stack direction="column" gap={2}>
            {others.map((item) => <QuestionButton key={item.kind} question={item} onAsk={handleAsk} />)}
          </Stack>
        )}
        <Fine>The plugin worked these answers out from this file. A connected agent reads your whole project, and by default its changes wait until a person approves them.</Fine>
        <Panel>
          <Stack direction="row" justify="between" align="center" gap={3} css={{ padding: '$2', borderBottom: '1px solid $borderSubtle', backgroundColor: '$bgDefault' }}>
            <ToggleGroup size="small" type="single" value={client} onValueChange={handleClient}>
              {CLIENTS.map((item) => <ToggleGroup.Item key={item.id} iconOnly={false} value={item.id}>{item.name}</ToggleGroup.Item>)}
            </ToggleGroup>
            <CopyButton text={current.setup} what={`mcp-${client}`} />
          </Stack>
          <Setup className="content">{current.setup}</Setup>
        </Panel>
        <Fine>{`${current.how} You sign in with your Studio account the first time.`}</Fine>
      </Stack>
    </Modal>
  );
}
