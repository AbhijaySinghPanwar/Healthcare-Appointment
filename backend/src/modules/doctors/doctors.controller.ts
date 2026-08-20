import { Response } from "express";
import * as service from "./doctors.service";
import { AuthedRequest } from "../../middleware/auth";
import { prisma } from "../../db/prisma";
import { HttpError } from "../../middleware/errorHandler";

export async function search(req: AuthedRequest, res: Response) {
  const { specialization } = req.query as { specialization?: string };
  res.json(await service.searchDoctors(specialization));
}

export async function specializations(_req: AuthedRequest, res: Response) {
  res.json(await service.listSpecializations());
}

export async function availability(req: AuthedRequest, res: Response) {
  const { date } = req.query as { date: string };
  res.json(await service.getDoctorAvailability(req.params.id, date));
}

export async function me(req: AuthedRequest, res: Response) {
  if (!req.user) throw new HttpError(401, "Unauthenticated");
  res.json(await service.getOwnDoctorProfile(req.user.userId));
}

export async function get(req: AuthedRequest, res: Response) {
  const doctor = await prisma.doctorProfile.findUnique({
    where: { id: req.params.id },
    include: { user: { select: { name: true } } },
  });
  if (!doctor) throw new HttpError(404, "Doctor not found");
  res.json(doctor);
}
