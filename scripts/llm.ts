import { llmClient, qwenClient } from '@/lib/llm';
import { CoreMessage, experimental_createMCPClient, generateText, streamText } from 'ai';
import dotenv from 'dotenv';
import * as readline from 'node:readline/promises';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp';
import { openai } from '@ai-sdk/openai';


dotenv.config();

const terminal = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

const userInfo = {
  "user_id": "A81B7A62-5A6B-498F-B13B-B05A0F82CBAC",
  "email": "jub@visai.com"
}
const messages: CoreMessage[] = [
  //   {
  //   role: 'system',
  //   content: `You are a helpful assistant. Answer questions concisely and accurately., you need to answer in thai, this is user information that you can help him/her ${JSON.stringify(userInfo)}`,
  // }
];

async function main() {
  // const transport = new StreamableHTTPClientTransport(
  //   new URL('http://localhost:8050/mcp'),
  // );
  // const mcpClient = await experimental_createMCPClient({
  //   transport,
  // });

  const sseClient = await experimental_createMCPClient({
    transport: {
      type: 'sse',
      url: 'http://localhost:8050/sse',
    },
  });

  const mcpClient = sseClient

  const toolSets = await mcpClient.tools()

  const tools = {
    ...toolSets
  }

  // console.log("tools", tools)


  while (true) {
    const userInput = await terminal.question('You: ');

    // TODO
    // Check user input before pushing message
    if(userInput=="<นัดหมายแพทย์>"){
      console.log("show ui")
      continue
    }

    messages.push({ role: 'user', content: userInput });

    const result = streamText({
      // model: llmClient('qwen3:8b'),
      // model: llmClient('qwen3:4b'),
      // model: llmClient("scb10x/typhoon2.1-gemma3-4b"),
      // model: llmClient("scb10x/typhoon2.1-gemma3-12b"),
      // model: qwenClient("Qwen/Qwen3-30B-A3B-GPTQ-Int4"),
      // model: llmClient("Qwen/Qwen3-30B-A3B-GPTQ-Int4"),
      // model: llmClient('qwen3:14b'),
       model: openai('gpt-4o'),
      // model: llmClient('llama3.2:3b'),
      // maxSteps: 10,
      maxRetries: 3,

      maxSteps: 10,
      tools: tools,
      messages,
      onError: (error) => {
        console.error('Error occurred while streaming text:', error);
      },
      onFinish: (response) => {
        // console.log('\nStreaming finished successfully:', response);
      }
    });

    let fullResponse = '';
    process.stdout.write('\nAssistant: ');
    for await (const delta of result.textStream) {
      fullResponse += delta;
      process.stdout.write(delta);
    }
    process.stdout.write('\n\n');
    console.log("\n")
    console.log("result", JSON.stringify(result, null, 2));
    console.log("\n")

    messages.push({ role: 'assistant', content: fullResponse });
    // messages.push({ role: 'assistant', content: result.text });

    // for debug
    // console.log(JSON.stringify(messages, null, 2));
  }
}

main().catch(console.error);