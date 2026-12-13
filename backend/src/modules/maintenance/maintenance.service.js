const mongoose = require('mongoose');
const MaintenanceIssue = require('../../db/models/MaintenanceIssue');
const Room = require('../../db/models/Room');
const Staff = require('../../db/models/Staff');
const { E } = require('../../utils/errors');
const { paginate } = require('../../utils/paginate');
const { sanitizeText } = require('../../utils/arabic');
const { audit } = require('../audit/audit.service');
const { recomputeRoomStatus } = require('../rooms/room.status');
const { OUT_OF_SERVICE } = require('../rooms/room.constants');
const { toMaintenanceIssueDto } = require('./maintenance.dto');

async function findActiveMaintenanceTechnician(technicianId, session) {
  if (!mongoose.isValidObjectId(technicianId)) {
    throw E.validation('Invalid technician_id');
  }
  const technician = await Staff.findOne({
    _id: technicianId,
    role: 'maintenance_technician',
    active: true,
  }).select('_id').session(session || null);
  if (!technician) {
    throw E.validation('technician_id must reference an active maintenance technician');
  }
  return technician._id;
}

async function createMaintenanceIssue({ room_id, problem, priority, notes, technician_id, staff, shift, now, ip }) {
  let room = null;
  if (mongoose.isValidObjectId(room_id)) {
    room = await Room.findById(room_id);
  }
  if (!room) {
    room = await Room.findOne({ room_number: String(room_id) });
  }
  if (!room) {
    throw E.notFound('Room not found');
  }
  if (OUT_OF_SERVICE.includes(room.status)) {
    throw E.conflict('Room is out of service', 'INVALID_STATUS_TRANSITION');
  }

  const cleanProblem = sanitizeText(problem);
  const cleanNotes = notes !== undefined && notes !== null ? sanitizeText(notes) : '';
  const shiftId = shift ? shift._id : null;
  const at = now || new Date();

  let issue;
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const assignedTechnicianId = technician_id
        ? await findActiveMaintenanceTechnician(technician_id, session)
        : null;
      const [created] = await MaintenanceIssue.create(
        [
          {
            room_id: room._id,
            shift_id: shiftId,
            staff_id: staff._id,
            technician_id: assignedTechnicianId,
            problem: cleanProblem,
            priority: priority || 'medium',
            status: 'open',
            notes: cleanNotes,
            created_at: at,
            resolved_at: null,
          },
        ],
        { session }
      );
      issue = created;

      await audit(
        {
          action: 'MAINTENANCE_CREATED',
          actorStaffId: staff._id,
          entity: 'MaintenanceIssue',
          entityId: issue._id,
          details: {
            room_id: String(issue.room_id),
            problem: issue.problem,
            priority: issue.priority,
            technician_id: assignedTechnicianId ? String(assignedTechnicianId) : null,
            shift_id: shiftId ? String(shiftId) : null,
          },
          ip,
        },
        { session }
      );

      // NEW: the room status is recomputed in the same transaction
      await recomputeRoomStatus({
        roomId: room._id,
        staff,
        shift,
        now: at,
        ip,
        session,
        note: 'Maintenance issue reported',
      });
    });
  } finally {
    await session.endSession();
  }

  issue.room_id = { _id: room._id, room_number: room.room_number };
  if (issue.technician_id) {
    issue.technician_id = await Staff.findById(issue.technician_id).select('_id name').lean();
  }
  return toMaintenanceIssueDto(issue);
}

async function listMaintenanceIssues({ status, priority, room_id, technician_id, page = 1, limit = 20 }) {
  const filter = {};
  if (status) filter.status = status;
  if (priority) filter.priority = priority;
  if (technician_id) {
    if (!mongoose.isValidObjectId(technician_id)) {
      throw E.validation('Invalid technician_id');
    }
    filter.technician_id = technician_id;
  }
  if (room_id) {
    if (mongoose.isValidObjectId(room_id)) {
      filter.room_id = room_id;
    } else {
      const room = await Room.findOne({ room_number: String(room_id) });
      filter.room_id = room ? room._id : null;
    }
  }

  return paginate(
    MaintenanceIssue,
    filter,
    {
      page,
      limit,
      sort: { createdAt: -1, _id: -1 },
      populate: [
        { path: 'room_id', select: 'room_number' },
        { path: 'technician_id', select: 'name' },
      ],
    },
    toMaintenanceIssueDto
  );
}

async function listMaintenanceTechnicians() {
  const technicians = await Staff.find({ role: 'maintenance_technician', active: true })
    .select('_id name')
    .sort({ name: 1 })
    .lean();
  return technicians.map((technician) => ({
    staff_id: String(technician._id),
    name: technician.name,
  }));
}

async function getMaintenanceIssue(issueId) {
  if (!mongoose.isValidObjectId(issueId)) {
    throw E.notFound('Maintenance issue not found');
  }

  const issue = await MaintenanceIssue.findById(issueId)
    .populate('room_id', 'room_number')
    .populate('technician_id', 'name');
  if (!issue) {
    throw E.notFound('Maintenance issue not found');
  }

  return toMaintenanceIssueDto(issue);
}

async function updateMaintenanceIssue({ issueId, priority, notes, status, technician_id, staff, shift, now, ip }) {
  if (!mongoose.isValidObjectId(issueId)) {
    throw E.notFound('Maintenance issue not found');
  }

  if (priority === undefined && notes === undefined && status === undefined && technician_id === undefined) {
    throw E.validation('At least one field must be provided');
  }

  const issue = await MaintenanceIssue.findById(issueId);
  if (!issue) {
    throw E.notFound('Maintenance issue not found');
  }

  if (issue.status === 'resolved') {
    throw E.conflict('Maintenance issue is already resolved and cannot be modified');
  }

  const at = now || new Date();
  const updates = {};
  const details = {};
  let condition = { _id: issue._id };

  if (priority !== undefined) {
    updates.priority = priority;
    details.priority = priority;
  }

  if (notes !== undefined) {
    const cleanNotes = notes ? sanitizeText(notes) : '';
    updates.notes = cleanNotes;
    details.notes = cleanNotes;
  }

  if (technician_id !== undefined) {
    const assignedTechnicianId = technician_id === null || technician_id === ''
      ? null
      : await findActiveMaintenanceTechnician(technician_id);
    updates.technician_id = assignedTechnicianId;
    details.technician_id = assignedTechnicianId ? String(assignedTechnicianId) : null;
  }

  if (status !== undefined) {
    if (status === 'in_progress') {
      if (issue.status !== 'open') {
        throw E.conflict('Issue can only transition to in_progress from open');
      }
      condition.status = 'open';
      updates.status = 'in_progress';
      details.status = 'in_progress';
    } else if (status === 'resolved') {
      if (!['open', 'in_progress'].includes(issue.status)) {
        throw E.conflict('Issue can only transition to resolved from open or in_progress');
      }
      condition.status = issue.status;
      updates.status = 'resolved';
      updates.resolved_at = at;
      details.status = 'resolved';
      details.resolved_at = at.toISOString();
    } else {
      throw E.validation(`Invalid status: ${status}`);
    }
  } else {
    condition.status = issue.status;
  }

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const res = await MaintenanceIssue.updateOne(condition, { $set: updates }, { session });
      if (res.modifiedCount !== 1) {
        throw E.conflict('Issue could not be updated or was modified concurrently');
      }

      await audit(
        {
          action: 'MAINTENANCE_UPDATED',
          actorStaffId: staff._id,
          entity: 'MaintenanceIssue',
          entityId: issue._id,
          details: {
            ...details,
            shift_id: shift ? String(shift._id) : null,
          },
          ip,
        },
        { session }
      );

      // NEW: when the issue is resolved, recompute the room status in the same transaction
      if (updates.status === 'resolved') {
        await recomputeRoomStatus({
          roomId: issue.room_id,
          staff,
          shift,
          now: at,
          ip,
          session,
          note: 'Maintenance issue resolved',
        });
      }
    });
  } finally {
    await session.endSession();
  }

  const updatedIssue = await MaintenanceIssue.findById(issue._id)
    .populate('room_id', 'room_number')
    .populate('technician_id', 'name');
  return toMaintenanceIssueDto(updatedIssue);
}

module.exports = {
  createMaintenanceIssue,
  listMaintenanceIssues,
  listMaintenanceTechnicians,
  getMaintenanceIssue,
  updateMaintenanceIssue,
};