import { SharedQuizClient } from "./SharedQuizClient";

export default async function SharedQuizPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <SharedQuizClient id={id} />;
}
