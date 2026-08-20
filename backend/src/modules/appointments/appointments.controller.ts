import { Response } from "express";
import * as service from "./appointments.service";
import { AuthedRequest } from "../../middleware/auth";
import { HttpError } from "../../middleware/errorHandler";

export async function hold(req: AuthedRequest, res: Response) {
  if (!req.user) throw new HttpError(401, "Unauthenticated");
  const appt = await service.holdSlot(req.user.userId, req.body.doctorId, new Date(req.body.startTime));
  res.status(201).json(appt);
}

export async function confirm(req: AuthedRequest, res: Response) {
  if (!req.user) throw new HttpError(401, "Unauthenticated");
  const appt = await service.confirmAppointment(req.params.id, req.user.userId, req.body.symptoms);
  res.json(appt);
}

export async function cancel(req: AuthedRequest, res: Response) {
  if (!req.user) throw new HttpError(401, "Unauthenticated");
  await service.cancelAppointment(req.params.id, req.user);
  res.status(204).send();
}

export async function reschedule(req: AuthedRequest, res: Response) {
  if (!req.user) throw new HttpError(401, "Unauthenticated");
  const appt = await service.rescheduleAppointment(req.params.id, req.user.userId, new Date(req.body.newStartTime));
  res.json(appt);
}

export async function mine(req: AuthedRequest, res: Response) {
  if (!req.user) throw new HttpError(401, "Unauthenticated");
  res.json(await service.listMine(req.user));
}

export async function get(req: AuthedRequest, res: Response) {
  if (!req.user) throw new HttpError(401, "Unauthenticated");
  res.json(await service.getAppointment(req.params.id, req.user));
}

export async function postVisit(req: AuthedRequest, res: Response) {
  if (!req.user) throw new HttpError(401, "Unauthenticated");
  const appt = await service.submitPostVisit(req.params.id, req.user.userId, req.body.notes, req.body.prescription);
  res.status(201).json(appt);
}
