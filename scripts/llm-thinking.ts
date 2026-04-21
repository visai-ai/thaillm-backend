import { llmClient } from '@/lib/llm';
import { CoreMessage, streamText } from 'ai';
import dotenv from 'dotenv';
import * as readline from 'node:readline/promises';

dotenv.config();

const terminal = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

const messages: CoreMessage[] = [{
  role: 'system',
  content: 'You are a helpful assistant. Answer questions concisely and accurately., you need to answer in thai',
}];

async function main() {
  while (true) {
    const userInput = await terminal.question('You: ');

    messages.push({ role: 'user', content: userInput });

    const result = streamText({
      model: llmClient('qwen3:4b'),
      messages,
    });

    let fullResponse = '';
    process.stdout.write('\nAssistant: ');
    let buffer = '';
    let inThink = false;
    for await (const delta of result.textStream) {
      fullResponse += delta;
      buffer += delta;
      while (true) {
        if (!inThink) {
          const thinkStart = buffer.indexOf('<think>');
          if (thinkStart !== -1) {
            // Output before <think>
            if (thinkStart > 0) {
              process.stdout.write(buffer.slice(0, thinkStart));
            }
            buffer = buffer.slice(thinkStart + 7); // skip <think>
            inThink = true;
            continue;
          } else {
            // No <think>, output all
            process.stdout.write(buffer);
            buffer = '';
            break;
          }
        } else {
          const thinkEnd = buffer.indexOf('</think>');
          if (thinkEnd !== -1) {
            // Log thinking part
            const thinking = buffer.slice(0, thinkEnd);
            console.log(`\n[thinking]: ${thinking}\n`);
            buffer = buffer.slice(thinkEnd + 8); // skip </think>
            inThink = false;
            continue;
          } else {
            // Still in <think>, wait for more
            break;
          }
        }
      }
    }
    process.stdout.write('\n\n');

    messages.push({ role: 'assistant', content: fullResponse });
  }
}

main().catch(console.error);