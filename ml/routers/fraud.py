"""
fraud.py — /ml/score-listing router
Called by Express backend after a listing is saved to the DB.
"""
 
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from typing import Optional, List, Any
 
router = APIRouter()
 
 
class ScoreListingRequest(BaseModel):
    """
    Mirrors the Listing + owner fields that Express sends.
    All fields except city and rent are optional — model degrades gracefully.
    """
    city:             str
    rent:             float
    bhkType:          Optional[str]       = "room"
    photos:           Optional[List[str]] = []
    description:      Optional[str]       = ""
    account_age_days: Optional[int]       = 365
    minimum_nights:   Optional[int]       = 1
    owner:            Optional[dict]      = {}
 
    class Config:
        extra = "allow"   # accept full listing object from Express
 
 
class ScoreListingResponse(BaseModel):
    fraud_score: float = Field(..., ge=0.0, le=1.0)
    is_flagged:  bool
 
 
@router.post(
    "/score-listing",
    response_model=ScoreListingResponse,
    summary="Score a listing for fraud",
    description=(
        "Internal endpoint — called by Express after listing creation. "
        "Returns fraud_score (0–1) and is_flagged boolean."
    ),
)
async def score_listing(body: ScoreListingRequest):
    try:
        from models.fraud_model import score
        return score(body.model_dump())
    except FileNotFoundError as e:
        raise HTTPException(status_code=503, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Scoring failed: {e}")