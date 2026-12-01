import { ChatPromptTemplate } from "@langchain/core/prompts";
import { StringOutputParser } from "@langchain/core/output_parsers";
import { prisma } from "../../lib/prisma";
import { chatModel } from "../../lib/llm";
import { vectorStore } from "../../lib/vectorStore";
import { AppError } from "../../utils/AppError";
import httpStatus from "http-status";
import type { IChatResponse, ISendChatMessagePayload } from "./chat.interface";
import {
	CHAT_SYSTEM_PROMPT,
	CONDENSE_QUESTION_PROMPT,
} from "./chat.prompt";

const TOP_K_PRODUCTS = 5;

const productSearchQueryChain = ChatPromptTemplate.fromMessages([
	["system", CONDENSE_QUESTION_PROMPT],
	["human", "{question}"],
])
	.pipe(chatModel)
	.pipe(new StringOutputParser());

const answerChain = ChatPromptTemplate.fromMessages([
	["system", CHAT_SYSTEM_PROMPT],
	["human", "{question}"],
])
	.pipe(chatModel)
	.pipe(new StringOutputParser());

const retrieveProducts = async (searchQuery: string) => {
	const matches = await vectorStore.similaritySearchWithScore(
		searchQuery,
		TOP_K_PRODUCTS,
	);
	const productIds = [
		...new Set(
			matches
				.map(([document]) => document.metadata.productId)
				.filter((id): id is string => typeof id === "string"),
		),
	];

	if (!productIds.length) {
		return [];
	}

	const products = await prisma.product.findMany({
		where: {
			id: { in: productIds },
			isDeleted: false,
			stock: { gt: 0 },
			category: { isDeleted: false },
		},
		select: {
			id: true,
			name: true,
			description: true,
			price: true,
			stock: true,
			sku: true,
			category: { select: { name: true } },
		},
	});

	return productIds
		.map((id) => products.find((product) => product.id === id))
		.filter((product): product is (typeof products)[number] =>
			Boolean(product),
		);
};

const buildContext = (
	products: Awaited<ReturnType<typeof retrieveProducts>>,
) => {
	if (!products.length) {
		return "No matching in-stock products were found.";
	}

	return products
		.map((product, index) =>
			[
				`Product ${index + 1}: ${product.name}`,
				`- Category: ${product.category.name}`,
				`- Price: ${product.price.toString()} BDT`,
				`- Stock: ${product.stock}`,
				`- SKU: ${product.sku}`,
				product.description ? `- Description: ${product.description}` : "",
			]
				.filter(Boolean)
				.join("\n"),
		)
		.join("\n\n");
};

const sendMessage = async (
	payload: ISendChatMessagePayload,
): Promise<IChatResponse> => {
	try {
		const searchQuery = await productSearchQueryChain.invoke({
			question: payload.message,
		});
		if (!searchQuery.trim()) {
			throw new Error("Chat model returned an empty product search query");
		}

		const products = await retrieveProducts(searchQuery);
		const answer = await answerChain.invoke({
			context: buildContext(products),
			question: payload.message,
		});

		return {
			answer,
			products: products.map((product) => ({
				id: product.id,
				name: product.name,
				category: product.category.name,
				price: product.price.toString(),
				stock: product.stock,
			})),
		};
	} catch (error) {
		console.error("Chat: failed to generate answer", error);
		throw new AppError(
			httpStatus.SERVICE_UNAVAILABLE,
			"Chat is temporarily unavailable. Please try again later",
		);
	}
};

export const ChatServices = {
	sendMessage,
};
