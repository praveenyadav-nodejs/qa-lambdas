import { Buffer } from "buffer";
import axios from "axios";
import Stripe from "stripe";
import type { APIGatewayProxyEvent, APIGatewayProxyResult } from "aws-lambda";

const stripe = new Stripe(process.env.STRIPE_SECRET as string);

export const handler = async (
  event: APIGatewayProxyEvent,
): Promise<APIGatewayProxyResult> => {
  const rawBody = event.isBase64Encoded
    ? Buffer.from(event.body as string, "base64").toString()
    : event.body;
  const sigHeader =
    event.headers["Stripe-Signature"] || event.headers["stripe-signature"];
  console.log("secret", process.env.WEBHOOK_SECRET);
  try {
    const stripeEvent = stripe.webhooks.constructEvent(
      rawBody as string,
      sigHeader as string,
      process.env.WEBHOOK_SECRET as string,
    );

    // Process the event
    console.log(
      "Successfully processed Stripe webhook:",
      stripeEvent.type,
      "stripe event: ",
      stripeEvent,
    );

    // Call the backend API with the Stripe event as payload
    await axios.post(`${process.env.API_BASE_URL}/api/v1/gift`, stripeEvent, {
      headers: {
        "Content-Type": "application/json",
        platform: 3,
        apptype: 3,
        username: process.env.LAMBDA_USER_NAME,
        password: process.env.LAMBDA_PASSWORD,
      },
    });

    // Respond to Stripe to acknowledge receipt of the webhook
    return {
      statusCode: 200,
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ received: true }),
    };
  } catch (error) {
    console.error("Error processing Stripe webhook:", error);
    return {
      statusCode: 400,
      body: JSON.stringify({ error: "Webhook Error" }),
    };
  }
};
