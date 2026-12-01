export interface ISendChatMessagePayload {
	message: string;
}

export interface IChatProduct {
	id: string;
	name: string;
	category: string;
	price: string;
	stock: number;
}

export interface IChatResponse {
	answer: string;
	products: IChatProduct[];
}