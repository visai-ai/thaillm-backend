import appConfig from "@/config/appConfig";
import logger from "@/config/logger";
import { getInstructions } from "@/tools/toolResultsProcessor";
import { tool } from "ai";
import { z } from "zod";

export const toolSearchMedicalFacts = tool({
  parameters: z.object({
    query: z.string(),
  }),
  execute: async (args: { query: string }, context?: { userMessage?: string }) => {
    try {
      const query = args.query || context?.userMessage || "";
      logger.info({ args, query }, "call tool_search_medical_facts");

      const apiUrl = appConfig.medicalFactsApiURL;
      const apiKey = appConfig.medicalFactsApiKey;

      if (!apiUrl || !apiKey) {
        throw new Error("Medical facts API configuration missing");
      }

      const response = await fetch(`${apiUrl}/query`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-API-Key": apiKey,
        },
        body: JSON.stringify({
          query,
          rerank: true,
        }),
      });

      if (!response.ok) {
        const errorText = await response.text();
        logger.error(
          {
            status: response.status,
            statusText: response.statusText,
            error: errorText,
          },
          "Medical facts API request failed"
        );
        throw new Error(
          `API request failed: ${response.status} ${response.statusText}`
        );
      }

      const data = await response.json();

      // console.log("Medical facts API response:", JSON.stringify(data, null, 2));

      // Extract facts array from response - API returns { facts: [...] }
      const facts = Array.isArray(data?.facts)
        ? data.facts
        : Array.isArray(data)
        ? data
        : [];

      // Deduplicate facts by source_article URL
      const usedUrls = new Set<string>();
      const uniqueFacts = facts.filter((fact: any) => {
        const url = fact?.source_article?.url;
        if (!url) return true; // Keep facts without URLs
        if (usedUrls.has(url)) return false; // Skip duplicates
        usedUrls.add(url);
        return true;
      });

      // Create sources mapping (i+1 -> fact)
      const sources: Record<number, any> = {};
      uniqueFacts.forEach((fact: any, i: number) => {
        sources[i + 1] = fact;
      });

      // Format search results
      const searchResults = uniqueFacts.map((fact: any, i: number) => {
        const content = fact?.content || fact?.text || JSON.stringify(fact);
        return `[${i + 1}] ${content}`;
      });

      // Return format { response, reference }
      const result = {
        response: {
          is_success: true,
          instruction: getInstructions().search_medical_facts || "",
          search_results: searchResults,
        },
        reference: sources,
      };

      // console.log("Medical facts API result:", JSON.stringify(result, null, 2));

      return JSON.stringify(result);
    } catch (error) {
      logger.error({ error }, "Error in tool_search_medical_facts");
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      logger.error(
        {
          message: errorMessage,
          stack: error instanceof Error ? error.stack : undefined,
          args,
        },
        "Error details"
      );

      throw error;
    }
  },
});
