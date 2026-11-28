import express from 'express';
import {
  getIssues,
  getIssueById,
  checkDuplicates,
  createIssue,
  updateStatus,
  toggleUpvote,
} from '../controllers/issueController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = express.Router();
const reportJson = express.json({ limit: '9mb' });

router.get('/', getIssues);
router.post('/check-duplicates', express.json({ limit: '16kb' }), checkDuplicates);
router.get('/:id', getIssueById);
router.post('/', protect, reportJson, createIssue);
router.patch('/:id/status', protect, reportJson, updateStatus);
router.post('/:id/upvote', protect, toggleUpvote);

export default router;
