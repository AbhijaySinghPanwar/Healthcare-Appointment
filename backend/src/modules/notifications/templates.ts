import { NotificationType } from "@prisma/client";

interface AppointmentContext {
  recipientName: string;
  doctorName?: string;
  patientName?: string;
  specialization?: string;
  startTime?: Date;
  rebookUrl?: string;
}

export function renderNotification(type: NotificationType, ctx: AppointmentContext): { subject: string; html: string } {
  const when = ctx.startTime ? ctx.startTime.toLocaleString("en-IN", { dateStyle: "full", timeStyle: "short" }) : "";

  switch (type) {
    case NotificationType.BOOKING_CONFIRMATION:
      return {
        subject: "Appointment confirmed",
        html: `<p>Hi ${ctx.recipientName},</p><p>Your appointment ${ctx.doctorName ? `with Dr. ${ctx.doctorName}` : ""}${
          ctx.patientName ? ` with patient ${ctx.patientName}` : ""
        } is confirmed for <strong>${when}</strong>.</p>`,
      };
    case NotificationType.CANCELLATION:
      return {
        subject: "Appointment cancelled",
        html: `<p>Hi ${ctx.recipientName},</p><p>The appointment scheduled for <strong>${when}</strong> has been cancelled.</p>`,
      };
    case NotificationType.LEAVE_CONFLICT:
      return {
        subject: "Your appointment has been cancelled — doctor unavailable",
        html: `<p>Hi ${ctx.recipientName},</p><p>Unfortunately Dr. ${ctx.doctorName} is unavailable for your appointment on <strong>${when}</strong>, so it has been cancelled.</p><p><a href="${ctx.rebookUrl}">Click here to re-book</a>.</p>`,
      };
    case NotificationType.REMINDER:
      return {
        subject: "Appointment reminder",
        html: `<p>Hi ${ctx.recipientName},</p><p>This is a reminder of your upcoming appointment on <strong>${when}</strong>.</p>`,
      };
    case NotificationType.MED_REMINDER:
      return {
        subject: "Medication reminder",
        html: `<p>Hi ${ctx.recipientName},</p><p>This is a reminder to take your prescribed medication as scheduled.</p>`,
      };
  }
}
