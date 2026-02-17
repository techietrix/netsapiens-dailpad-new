import { Router, type Request, type Response } from 'express';
import { Call } from '../models/Call';

const router = Router();

// GET /api/calls - List all calls, most recent first
router.get('/', async (_req: Request, res: Response) => {
  try {
    const calls = await Call.find()
      .sort({ startTime: -1 })
      .limit(50)
      .lean();
    res.json(calls);
  } catch (err) {
    console.error('[API] Failed to fetch calls:', err);
    res.status(500).json({ error: 'Failed to fetch calls' });
  }
});

// GET /api/calls/:callId - Get a single call with transcript
router.get('/:callId', async (req: Request, res: Response) => {
  try {
    const call = await Call.findOne({ callId: req.params.callId }).lean();
    if (!call) {
      res.status(404).json({ error: 'Call not found' });
      return;
    }
    res.json(call);
  } catch (err) {
    console.error('[API] Failed to fetch call:', err);
    res.status(500).json({ error: 'Failed to fetch call' });
  }
});

// POST /api/calls - Create a call record (called by frontend on call start)
router.post('/', async (req: Request, res: Response) => {
  try {
    const { callId, callerNumber, callerName, receiverNumber, direction } = req.body;
    const call = await Call.create({
      callId,
      callerNumber,
      callerName: callerName || '',
      receiverNumber,
      direction,
      status: 'in-progress',
      startTime: new Date(),
    });
    res.status(201).json(call);
  } catch (err) {
    console.error('[API] Failed to create call:', err);
    res.status(500).json({ error: 'Failed to create call' });
  }
});

// PATCH /api/calls/:callId - Update call (e.g., set endTime, status)
router.patch('/:callId', async (req: Request, res: Response) => {
  try {
    const updates = req.body;
    const call = await Call.findOneAndUpdate(
      { callId: req.params.callId },
      { $set: updates },
      { new: true },
    ).lean();

    if (!call) {
      res.status(404).json({ error: 'Call not found' });
      return;
    }
    res.json(call);
  } catch (err) {
    console.error('[API] Failed to update call:', err);
    res.status(500).json({ error: 'Failed to update call' });
  }
});

export default router;
