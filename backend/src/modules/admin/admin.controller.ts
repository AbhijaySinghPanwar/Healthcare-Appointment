import { Response } from "express";
import * as service from "./admin.service";
import { AuthedRequest } from "../../middleware/auth";
import { AppointmentStatus } from "@prisma/client";

export async function createDoctor(req: AuthedRequest, res: Response) {
  const doctor = await service.createDoctor(req.body);
  res.status(201).json(doctor);
}

export async function updateDoctor(req: AuthedRequest, res: Response) {
  res.json(await service.updateDoctor(req.params.id, req.body));
}

export async function createLeave(req: AuthedRequest, res: Response) {
  if (!req.user) return res.status(401).json({ error: "Unauthenticated" });
  const result = await service.createLeave(req.params.id, req.user.userId, req.body.startDate, req.body.endDate, req.body.reason);
  res.status(201).json(result);
}

export async function listLeave(req: AuthedRequest, res: Response) {
  res.json(await service.listLeave(req.params.id));
}

export async function listAppointments(req: AuthedRequest, res: Response) {
  const { status, doctorId, from, to } = req.query as Record<string, string | undefined>;
  res.json(
    await service.listAppointments({
      status: status as AppointmentStatus | undefined,
      doctorId,
      from,
      to,
    })
  );
}

export async function failedItems(_req: AuthedRequest, res: Response) {
  res.json(await service.listFailedItems());
}
